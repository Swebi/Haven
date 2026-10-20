import { UnrecoverableError, type Job } from 'bullmq';
import { google, type gmail_v1 } from 'googleapis';
import { categorizer } from '../categorizer/index.js';
import { isAiTaggingEnabled } from '../env.js';
import { decryptSecret } from '../lib/crypto.js';
import {
  clientForRefreshToken,
  googleErrorStatus,
  isGoogleConfigured,
  isInvalidGrant,
} from '../lib/google.js';
import { parseMoney } from '../lib/money.js';
import { monthRange } from '../lib/month.js';
import { prisma } from '../lib/prisma.js';
import { accountKey, resolveAccounts } from '../services/accounts.js';
import { compatibleDirections } from '../services/tagging.js';
import {
  GMAIL_SENDER_QUERY,
  collapseWhitespace,
  htmlToText,
  parseText,
  redactSensitive,
} from '../parsers/index.js';
import type { ParsedTransaction } from '../parsers/index.js';
import { enqueueAiTagging } from './ai-queue.js';
import type { SyncProgress, SyncResult, SyncUserData } from './sync-queue.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const FETCH_BATCH = 10;
const UNPARSED_BODY_CHARS = 2000;

/** Gmail search for this run. Epoch seconds avoid Gmail's timezone handling of dates. */
export function buildQuery(lastSyncAt: Date | null, month: string | null): string {
  const toEpoch = (d: Date) => Math.floor(d.getTime() / 1000);
  if (month) {
    // Alerts can arrive a day after the transaction, and Gmail dates are not in IST,
    // so widen the window by a day on both sides. Out-of-month rows are still real payments.
    const { gte, lt } = monthRange(month);
    const after = new Date(gte.getTime() - DAY_MS);
    const before = new Date(lt.getTime() + DAY_MS);
    return `${GMAIL_SENDER_QUERY} after:${toEpoch(after)} before:${toEpoch(before)}`;
  }
  if (!lastSyncAt) return GMAIL_SENDER_QUERY;
  return `${GMAIL_SENDER_QUERY} after:${toEpoch(new Date(lastSyncAt.getTime() - DAY_MS))}`;
}

/** The user unticked the Gmail permission on the consent screen. */
export function isMissingScope(err: unknown): boolean {
  return (
    googleErrorStatus(err) === 403 &&
    err instanceof Error &&
    /insufficient.?permission|insufficient authentication scopes/i.test(err.message)
  );
}

async function listMessageIds(gmail: gmail_v1.Gmail, q: string): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const res = await gmail.users.messages.list({ userId: 'me', q, maxResults: 500, pageToken });
    for (const m of res.data.messages ?? []) if (m.id) ids.push(m.id);
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return ids;
}

function decodeBody(data: string | null | undefined): string {
  return data ? Buffer.from(data, 'base64url').toString('utf8') : '';
}

/** Depth-first search for the first part with the given MIME type. */
function findPart(part: gmail_v1.Schema$MessagePart | undefined, mimeType: string): string | null {
  if (!part) return null;
  if (part.mimeType === mimeType && part.body?.data) return decodeBody(part.body.data);
  for (const child of part.parts ?? []) {
    const found = findPart(child, mimeType);
    if (found !== null) return found;
  }
  return null;
}

export interface FetchedEmail {
  id: string;
  subject: string;
  receivedAt: Date;
  text: string;
}

export async function fetchEmail(gmail: gmail_v1.Gmail, id: string): Promise<FetchedEmail> {
  const { data } = await gmail.users.messages.get({ userId: 'me', id, format: 'full' });
  const headers = data.payload?.headers ?? [];
  const subject = headers.find((h) => h.name?.toLowerCase() === 'subject')?.value ?? '';
  // Prefer HTML (what the bank actually designs), fall back to plain text.
  const html = findPart(data.payload, 'text/html');
  const text =
    html !== null
      ? htmlToText(html)
      : collapseWhitespace(findPart(data.payload, 'text/plain') ?? '');
  return {
    id,
    subject,
    receivedAt: new Date(Number(data.internalDate ?? Date.now())),
    text,
  };
}

/** Message ids this user has already imported or already recorded as unparsed. */
async function knownMessageIds(userId: string, ids: string[]): Promise<Set<string>> {
  const known = new Set<string>();
  for (let i = 0; i < ids.length; i += 1000) {
    const chunk = ids.slice(i, i + 1000);
    const [txns, unparsed] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId, gmailMessageId: { in: chunk } },
        select: { gmailMessageId: true },
      }),
      prisma.unparsedEmail.findMany({
        where: { userId, gmailMessageId: { in: chunk } },
        select: { gmailMessageId: true },
      }),
    ]);
    for (const t of txns) known.add(t.gmailMessageId);
    for (const u of unparsed) known.add(u.gmailMessageId);
  }
  return known;
}

/** The linked Account id for a parsed transaction, or null when its alert has no last 4. */
export function accountIdFor(ids: Map<string, string>, txn: ParsedTransaction): string | null {
  const key = accountKey(txn);
  return key ? (ids.get(key) ?? null) : null;
}

async function storeBatch(
  userId: string,
  parsed: { email: FetchedEmail; txn: ParsedTransaction }[],
  unparsed: FetchedEmail[],
): Promise<{ stored: number; duplicates: number; unparsed: number }> {
  let stored = 0;
  if (parsed.length > 0) {
    const categories = await categorizer.categorize(
      userId,
      parsed.map(({ txn }) => ({
        merchantKey: txn.merchantKey,
        merchant: txn.merchant,
        vpa: txn.vpa,
        direction: txn.direction,
      })),
      prisma,
    );
    // A vendor rule only applies when its category allows this direction, so a refund from a
    // vendor you tagged as an expense does not land in that expense category.
    const ruleCategories = await prisma.category.findMany({
      where: { id: { in: [...new Set(categories.values())] } },
      select: { id: true, directions: true },
    });
    const directionsById = new Map(ruleCategories.map((c) => [c.id, c.directions]));
    const accountIds = await resolveAccounts(
      userId,
      parsed.map(({ txn }) => txn),
    );
    // skipDuplicates -> INSERT ... ON CONFLICT DO NOTHING, on both (userId, gmailMessageId)
    // and (userId, upiRef), so a re-sent alert for the same UPI payment is ignored.
    const result = await prisma.transaction.createMany({
      data: parsed.map(({ email, txn }) => {
        const ruleCategoryId = categories.get(txn.merchantKey);
        const ruleDirections = ruleCategoryId ? directionsById.get(ruleCategoryId) : undefined;
        const categoryId =
          ruleCategoryId &&
          ruleDirections &&
          compatibleDirections(txn.direction).includes(ruleDirections)
            ? ruleCategoryId
            : null;
        return {
          userId,
          gmailMessageId: email.id,
          upiRef: txn.upiRef,
          direction: txn.direction,
          amount: parseMoney(txn.amount),
          accountLast4: txn.last4,
          accountId: accountIdFor(accountIds, txn),
          vpa: txn.vpa,
          merchant: txn.merchant,
          merchantKey: txn.merchantKey,
          txnDate: new Date(`${txn.txnDate}T00:00:00Z`),
          receivedAt: email.receivedAt,
          categoryId,
          taggedBy: categoryId ? ('RULE' as const) : null,
        };
      }),
      skipDuplicates: true,
    });
    stored = result.count;
  }

  let unparsedCount = 0;
  if (unparsed.length > 0) {
    const result = await prisma.unparsedEmail.createMany({
      data: unparsed.map((e) => ({
        userId,
        gmailMessageId: e.id,
        // Redacted before truncation, so a cut can never leave a partial long number behind.
        subject: redactSensitive(e.subject).slice(0, 500),
        bodyText: redactSensitive(e.text).slice(0, UNPARSED_BODY_CHARS),
      })),
      skipDuplicates: true,
    });
    unparsedCount = result.count;
  }

  return { stored, duplicates: parsed.length - stored, unparsed: unparsedCount };
}

const report = (job: Job<SyncUserData>, progress: SyncProgress) => job.updateProgress(progress);

export async function runUserSync(job: Job<SyncUserData>): Promise<SyncResult> {
  const { userId, month } = job.data;
  const startedAt = new Date();
  const account = await prisma.googleAccount.findUnique({ where: { userId } });
  // Disconnected while the job was queued: nothing to do.
  if (!account) return { stored: 0, unparsed: 0, skipped: 0 };
  if (account.status === 'NEEDS_RECONNECT') {
    throw new UnrecoverableError('Gmail access was revoked. Reconnect Gmail to sync again.');
  }

  if (!isGoogleConfigured()) {
    throw new UnrecoverableError(
      'Google OAuth is not configured on the server (GOOGLE_CLIENT_ID).',
    );
  }

  const auth = clientForRefreshToken(decryptSecret(account.refreshTokenEnc));
  const gmail = google.gmail({ version: 'v1', auth });

  try {
    await report(job, { phase: 'listing', found: 0, processed: 0 });
    const ids = await listMessageIds(gmail, buildQuery(account.lastSyncAt, month));
    const known = await knownMessageIds(userId, ids);
    const fresh = ids.filter((id) => !known.has(id));
    const result: SyncResult = { stored: 0, unparsed: 0, skipped: ids.length - fresh.length };
    await report(job, { phase: 'reading', found: fresh.length, processed: 0 });

    for (let i = 0; i < fresh.length; i += FETCH_BATCH) {
      const emails = await Promise.all(
        fresh.slice(i, i + FETCH_BATCH).map((id) => fetchEmail(gmail, id)),
      );
      const parsed: { email: FetchedEmail; txn: ParsedTransaction }[] = [];
      const unparsed: FetchedEmail[] = [];
      for (const email of emails) {
        const match = parseText(email.text);
        if (match) parsed.push({ email, txn: match.transaction });
        else unparsed.push(email);
      }
      const batch = await storeBatch(userId, parsed, unparsed);
      result.stored += batch.stored;
      result.unparsed += batch.unparsed;
      result.skipped += batch.duplicates + (unparsed.length - batch.unparsed);
      await report(job, {
        phase: 'reading',
        found: fresh.length,
        processed: Math.min(fresh.length, i + emails.length),
      });
    }

    // A single-month rescan does not move the incremental cursor, so it cannot hide
    // older mail from the next regular sync.
    if (!month) {
      await prisma.googleAccount.update({ where: { userId }, data: { lastSyncAt: startedAt } });
    }
    // Tagging runs in its own queue so the payments show up now. A failed enqueue never
    // fails the sync: the next sync enqueues it again.
    if (isAiTaggingEnabled) {
      await enqueueAiTagging(userId).catch((err: unknown) => {
        console.warn(
          `[sync] could not enqueue ai tagging for ${userId}: ${err instanceof Error ? err.name : 'error'}`,
        );
      });
    }
    return result;
  } catch (err) {
    if (isInvalidGrant(err) || isMissingScope(err)) {
      await prisma.googleAccount.updateMany({
        where: { userId },
        data: { status: 'NEEDS_RECONNECT' },
      });
      throw new UnrecoverableError('Gmail access was revoked. Reconnect Gmail to sync again.');
    }
    const status = googleErrorStatus(err);
    if (status === 400 || status === 404) {
      // Malformed requests will not fix themselves on retry.
      throw new UnrecoverableError(`Gmail rejected the request (HTTP ${status}).`);
    }
    throw err; // Transient (network, 403/429 rate limits, 5xx): retried with exponential backoff.
  }
}

/** Repeatable job: queue a sync for every user whose Gmail connection is healthy. */
export async function enqueueAllActiveUsers(
  enqueue: (userId: string) => Promise<unknown>,
): Promise<{ enqueued: number }> {
  const accounts = await prisma.googleAccount.findMany({
    where: { status: 'ACTIVE', user: { isDemo: false } },
    select: { userId: true },
  });
  for (const a of accounts) await enqueue(a.userId);
  return { enqueued: accounts.length };
}
