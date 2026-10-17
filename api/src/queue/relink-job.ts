import { UnrecoverableError, type Job } from 'bullmq';
import { google, type gmail_v1 } from 'googleapis';
import { decryptSecret } from '../lib/crypto.js';
import {
  clientForRefreshToken,
  googleErrorStatus,
  isGoogleConfigured,
  isInvalidGrant,
} from '../lib/google.js';
import { prisma } from '../lib/prisma.js';
import { parseText, type ParsedTransaction } from '../parsers/index.js';
import { resolveAccounts } from '../services/accounts.js';
import { accountIdFor, fetchEmail, isMissingScope, type FetchedEmail } from './sync-job.js';
import type { RelinkData, RelinkProgress, RelinkResult } from './sync-queue.js';

/** Gmail allows 250 quota units per user per second; messages.get costs 5. */
const FETCH_BATCH = 10;
const BATCH_PAUSE_MS = 250;
const FETCH_RETRIES = 3;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 429 and 5xx back off and retry here, so one slow message does not restart the whole job. */
async function fetchWithRetry(gmail: gmail_v1.Gmail, id: string): Promise<FetchedEmail | null> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fetchEmail(gmail, id);
    } catch (err) {
      const status = googleErrorStatus(err);
      if (status === 404) return null; // The email was deleted: the payment stays unlinked.
      const transient = status === 429 || (status !== undefined && status >= 500);
      if (!transient || attempt >= FETCH_RETRIES) throw err;
      await sleep(1000 * 2 ** attempt);
    }
  }
}

/**
 * relink-accounts: for one user, re-read the email behind every payment with no accountId,
 * re-parse it and set accountId (creating the Account if needed). It writes nothing else:
 * categories, tags, notes, amounts and dates are never touched. Rows linked in an earlier
 * attempt are skipped on retry, so it resumes where it stopped.
 */
export async function runRelink(job: Job<RelinkData>): Promise<RelinkResult> {
  const { userId } = job.data;
  const account = await prisma.googleAccount.findUnique({ where: { userId } });
  if (!account) return { total: 0, scanned: 0, linked: 0, unlinked: 0 };
  if (account.status === 'NEEDS_RECONNECT') {
    throw new UnrecoverableError('Gmail access was revoked. Reconnect Gmail to rescan.');
  }
  if (!isGoogleConfigured()) {
    throw new UnrecoverableError(
      'Google OAuth is not configured on the server (GOOGLE_CLIENT_ID).',
    );
  }
  const gmail = google.gmail({
    version: 'v1',
    auth: clientForRefreshToken(decryptSecret(account.refreshTokenEnc)),
  });

  const rows = await prisma.transaction.findMany({
    where: { userId, accountId: null },
    select: { id: true, gmailMessageId: true },
    orderBy: [{ txnDate: 'desc' }, { id: 'asc' }],
  });
  const progress: RelinkProgress = { total: rows.length, scanned: 0, linked: 0, unlinked: 0 };
  await job.updateProgress({ ...progress });

  try {
    for (let i = 0; i < rows.length; i += FETCH_BATCH) {
      const batch = rows.slice(i, i + FETCH_BATCH);
      const emails = await Promise.all(batch.map((r) => fetchWithRetry(gmail, r.gmailMessageId)));

      const parsed: { id: string; txn: ParsedTransaction }[] = [];
      batch.forEach((row, n) => {
        const email = emails[n];
        const txn = email ? parseText(email.text)?.transaction : undefined;
        if (txn) parsed.push({ id: row.id, txn });
      });
      const accountIds = await resolveAccounts(
        userId,
        parsed.map((p) => p.txn),
      );

      let linkedNow = 0;
      for (const { id, txn } of parsed) {
        const accountId = accountIdFor(accountIds, txn);
        if (!accountId) continue;
        // Only accountId, and only while it is still empty.
        const { count } = await prisma.transaction.updateMany({
          where: { id, userId, accountId: null },
          data: { accountId },
        });
        linkedNow += count;
      }

      progress.scanned += batch.length;
      progress.linked += linkedNow;
      progress.unlinked += batch.length - linkedNow;
      await job.updateProgress({ ...progress });
      if (i + FETCH_BATCH < rows.length) await sleep(BATCH_PAUSE_MS);
    }
    return progress;
  } catch (err) {
    if (isInvalidGrant(err) || isMissingScope(err)) {
      await prisma.googleAccount.updateMany({
        where: { userId },
        data: { status: 'NEEDS_RECONNECT' },
      });
      throw new UnrecoverableError('Gmail access was revoked. Reconnect Gmail to rescan.');
    }
    throw err; // Transient: the job is retried with exponential backoff.
  }
}
