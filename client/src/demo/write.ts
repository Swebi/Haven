// What the demo's user can change, and the pretend sync. Validation and rules mirror the API's
// routes (`routes/transactions.ts`, `categories.ts`, `accounts.ts`) and `services/tagging.ts`.

import { slugify } from '@api/data/categories';
import { DEMO_ACCOUNTS, DEMO_SYNC_BATCH } from '@api/data/demo-ledger';
import { toMerchantKey } from '@api/lib/text';
import { ApiError } from '@/lib/api';
import { addDays, todayIst } from '@/lib/day';
import type { AiTagStatus, CategoryNode, QuipStats, SyncStatus, Transaction } from '@/lib/types';
import { freshNode, wireTxn } from './figures';
import { formatPaise, parsePaise } from './money';
import type { Cat, Db, Txn } from './state';

const notFound = (message: string) => new ApiError(404, 'not_found', message);
const bad = (message: string, code = 'invalid_request') => new ApiError(400, code, message);

// ---- tagging --------------------------------------------------------------------------------

/** How many of this vendor's other payments a vendor-wide tag would change. */
export function relatedCount(db: Db, id: string): { count: number } {
  const target = db.txns.find((t) => t.id === id);
  if (!target) throw notFound('That transaction does not exist.');
  let count = 0;
  for (const t of db.txns) {
    if (t.merchantKey === target.merchantKey && t.id !== id && t.taggedBy !== 'USER') count += 1;
  }
  return { count };
}

export interface TagBody {
  categoryId?: string | null;
  note?: string | null;
  applyToVendor?: boolean;
}

/**
 * Tag one payment and remember the vendor: the vendor rule is rewritten, this payment becomes
 * `USER`-tagged, and (unless `applyToVendor` is false) the vendor's other payments that were not
 * tagged by hand follow it, when the category fits their direction. A null `categoryId` clears
 * only this payment. A note can be saved on its own.
 */
export function tagTransaction(
  db: Db,
  id: string,
  body: TagBody,
): { transaction: Transaction; updatedOthers: number } {
  if (body.categoryId === undefined && body.note === undefined) {
    throw bad('Send a category or a note.');
  }
  if (typeof body.note === 'string' && body.note.length > 280) {
    throw bad('Keep notes under 280 characters.');
  }
  const target = db.txns.find((t) => t.id === id);
  if (!target) throw notFound('That transaction does not exist.');

  const cat = typeof body.categoryId === 'string' ? db.cats.get(body.categoryId) : undefined;
  if (typeof body.categoryId === 'string') {
    if (!cat || cat.archived) throw notFound('That category does not exist. Pick another one.');
    if (cat.directions !== 'BOTH' && cat.directions !== target.direction) {
      throw bad(
        `${cat.name} is not for ${target.direction === 'DEBIT' ? 'payments out' : 'money in'}. Pick another category.`,
        'category_direction',
      );
    }
  }

  if (body.note !== undefined) target.note = body.note === null ? null : body.note.trim() || null;
  if (body.categoryId === null) {
    target.categoryId = null;
    target.taggedBy = null;
    return { transaction: wireTxn(db, target), updatedOthers: 0 };
  }
  if (!cat) return { transaction: wireTxn(db, target), updatedOthers: 0 };

  db.seq += 1;
  db.rules.set(target.merchantKey, { categoryId: cat.id, seq: db.seq });
  target.categoryId = cat.id;
  target.taggedBy = 'USER';
  let updatedOthers = 0;
  if (body.applyToVendor ?? true) {
    for (const t of db.txns) {
      if (t.id === target.id || t.merchantKey !== target.merchantKey || t.taggedBy === 'USER')
        continue;
      // A DEBIT-only category never lands on this vendor's incoming payments, and vice versa.
      if (cat.directions !== 'BOTH' && cat.directions !== t.direction) continue;
      t.categoryId = cat.id;
      t.taggedBy = 'RULE';
      updatedOthers += 1;
    }
  }
  return { transaction: wireTxn(db, target), updatedOthers };
}

// ---- categories and accounts ----------------------------------------------------------------

export interface CategoryBody {
  name?: unknown;
  parentId?: unknown;
  icon?: unknown;
  keywords?: unknown;
}

const collapse = (s: string) => s.replace(/\s+/g, ' ');

/** A custom category (or subcategory). It is the demo user's own, and lasts until a reload. */
export function createCategory(db: Db, body: CategoryBody): CategoryNode {
  const name = typeof body.name === 'string' ? collapse(body.name.trim()) : '';
  if (name.length < 1) throw bad('Give the category a name.');
  if (name.length > 40) throw bad('Keep category names under 40 characters.');
  const icon = typeof body.icon === 'string' ? body.icon : '';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(icon) || icon.length > 40)
    throw bad('Pick an icon from the list.');
  let keywords: string[] = [];
  if (body.keywords !== undefined) {
    if (!Array.isArray(body.keywords) || !body.keywords.every((k) => typeof k === 'string')) {
      throw bad('Use at most 10 keywords.');
    }
    if (body.keywords.length > 10) throw bad('Use at most 10 keywords.');
    keywords = body.keywords.map((k: string) => k.trim().toLowerCase());
    if (keywords.some((k) => k.length < 1 || k.length > 30))
      throw bad('Keywords are 1 to 30 characters.');
  }

  let parent: Cat | null = null;
  if (typeof body.parentId === 'string' && body.parentId) {
    parent = db.cats.get(body.parentId) ?? null;
    if (!parent || parent.archived) throw notFound('That group does not exist.');
    if (parent.parentId) {
      throw bad('Categories go two levels deep. Pick a group, not a subcategory.', 'too_deep');
    }
  }
  const parentId = parent?.id ?? null;

  const clash = [...db.cats.values()].find(
    (c) => c.parentId === parentId && !c.archived && c.name.toLowerCase() === name.toLowerCase(),
  );
  if (clash) {
    throw new ApiError(
      409,
      'category_exists',
      parentId === null
        ? `There is already a category called ${clash.name}. Use it, or pick another name.`
        : `That group already has ${clash.name}. Use it, or pick another name.`,
    );
  }

  const base = parent ? `${parent.slug}/${slugify(name)}` : slugify(name) || 'custom';
  const own = [...db.cats.values()].filter((c) => !c.isSystem);
  const taken = new Set(own.filter((c) => c.slug.startsWith(base)).map((c) => c.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${String(n)}`;

  const created: Cat = {
    id: `demo-category-${String(own.length + 1)}`,
    parentId,
    slug,
    name,
    description: '',
    icon,
    keywords,
    kind: parent?.kind ?? 'EXPENSE',
    directions: parent?.directions ?? 'BOTH',
    sortOrder: Math.max(100000, ...own.map((c) => c.sortOrder)) + 1,
    isSystem: false,
    archived: false,
  };
  db.cats.set(created.id, created);
  return freshNode(created);
}

/** Rename an account or card. The "last 4 only" rule covers nicknames too. */
export function renameAccount(db: Db, id: string, body: { nickname?: unknown }) {
  const acct = db.accts.find((a) => a.id === id);
  if (!acct) throw notFound('That account does not exist.');
  if (body.nickname !== null && typeof body.nickname !== 'string') throw bad('Send a nickname.');
  const nickname = body.nickname === null ? null : collapse(body.nickname.trim());
  if (nickname !== null && nickname.length > 24) throw bad('Keep nicknames to 24 characters.');
  if (nickname !== null && /\d(?:[ -]?\d){4,}/.test(nickname)) {
    throw bad(
      'Nicknames cannot hold more than 4 digits in a row. Use a name like "salary" instead.',
    );
  }
  acct.nickname = nickname || null;
  return {
    account: {
      id: acct.id,
      bank: acct.bank,
      kind: acct.kind,
      last4: acct.last4,
      nickname: acct.nickname,
    },
  };
}

// ---- the sync screen's jokes ------------------------------------------------------------------

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const SMALL_PAYMENT = 10000; // paise: 100 rupees
/** A vendor needs this many payments before the sync screen teases about it. */
const MIN_REPEAT_COUNT = 3;
const FLAG_PATTERNS: Record<string, RegExp> = {
  swiggy: /swiggy/,
  zomato: /zomato/,
  amazon: /amazon|amzn/,
  uber: /uber/,
  blinkit: /blinkit/,
  zepto: /zepto/,
  chai: /chai|coffee|tea\b|cafe|brew|tokai|starbucks|chaayos/,
};

/** A few numbers about one month: counts, one vendor name, one amount. Never rows. */
export function quips(db: Db, month: string): QuipStats {
  const rows = db.txns.filter((t) => t.direction === 'DEBIT' && t.txnDate.slice(0, 7) === month);
  const flags = Object.fromEntries(Object.keys(FLAG_PATTERNS).map((k) => [k, false]));
  const perVendor = new Map<string, { name: string; count: number }>();
  const perWeekday = new Array<number>(7).fill(0);
  let small = 0;
  let biggest: Txn | null = null;

  for (const t of rows) {
    for (const [flag, pattern] of Object.entries(FLAG_PATTERNS)) {
      if (pattern.test(t.merchantKey)) flags[flag] = true;
    }
    const vendor = perVendor.get(t.merchantKey) ?? { name: t.merchant, count: 0 };
    vendor.count += 1;
    perVendor.set(t.merchantKey, vendor);
    const weekday = new Date(`${t.txnDate}T00:00:00Z`).getUTCDay();
    perWeekday[weekday] = (perWeekday[weekday] ?? 0) + 1;
    if (t.paise < SMALL_PAYMENT) small += 1;
    if (!biggest || t.paise > biggest.paise) biggest = t;
  }

  const topVendor = [...perVendor.values()].sort((a, b) => b.count - a.count)[0];
  return {
    month,
    payments: rows.length,
    flags,
    topVendor: topVendor && topVendor.count >= MIN_REPEAT_COUNT ? topVendor : null,
    smallPayments: small,
    biggest: biggest ? { amount: formatPaise(biggest.paise), merchant: biggest.merchant } : null,
    busiestWeekday:
      rows.length >= 7 ? (WEEKDAYS[perWeekday.indexOf(Math.max(...perWeekday))] ?? null) : null,
  };
}

// ---- the pretend sync -------------------------------------------------------------------------

// The same timeline as the shared demo's job (`api/src/queue/demo-sync.ts`): it lists, reads,
// then stores a small batch. Nothing is read or sent anywhere.
const LISTING_MS = 1400;
const FOUND_MS = 3000;
const DONE_MS = 4400;

const idleSync = (): SyncStatus => ({
  state: 'idle',
  month: null,
  progress: null,
  result: null,
  error: null,
  finishedAt: null,
});

export const idleAi = (): AiTagStatus => ({
  state: 'idle',
  progress: null,
  result: null,
  error: null,
  finishedAt: null,
});

/** Adds the batch once, when the job's time is up. Every request calls this first. */
export function settleSync(db: Db, now: number): void {
  const job = db.sync;
  if (!job || job.applied || now - job.startedAt < DONE_MS) return;
  job.applied = true;
  job.finishedAt = new Date(job.startedAt + DONE_MS).toISOString();

  const batch = db.liveBatches;
  db.liveBatches += 1;
  const today = todayIst();
  DEMO_SYNC_BATCH.forEach((item, i) => {
    const spec = DEMO_ACCOUNTS[item.account];
    const acct = db.accts.find((a) => a.kind === spec.kind && a.last4 === spec.last4);
    if (!acct) return;
    const card = item.account === 'debit';
    const merchantKey = toMerchantKey(item.merchant);
    const rule = item.bare ? null : (db.rules.get(merchantKey) ?? null);
    const date = addDays(today, item.dayOffset);
    const whole = item.bare ? item.rupees : item.rupees + (batch % 6) * 13;
    const amount = item.merchant === 'UBER INDIA' ? `${String(whole)}.50` : `${String(whole)}.00`;
    db.txns.push({
      id: `demo-live-${String(batch)}-${String(i)}`,
      direction: 'DEBIT',
      paise: parsePaise(amount),
      accountId: acct.id,
      vpa: card ? `card ending ${spec.last4}` : item.vpa,
      upiRef: card ? null : `93${String(800000 + batch * 10 + i).padStart(10, '0')}`,
      merchant: item.merchant,
      merchantKey,
      txnDate: date,
      receivedAt:
        item.dayOffset === 0
          ? new Date(job.startedAt + DONE_MS).toISOString()
          : new Date(`${date}T21:10:00+05:30`).toISOString(),
      note: null,
      categoryId: rule?.categoryId ?? null,
      taggedBy: rule ? 'RULE' : null,
    });
  });
}

/** The job as `GET /sync/status` reports it, by how long it has been running. */
export function syncStatus(db: Db, now: number): SyncStatus {
  const job = db.sync;
  if (!job) return idleSync();
  const found = DEMO_SYNC_BATCH.length;
  const elapsed = now - job.startedAt;
  const base = { month: job.month, error: null };
  if (elapsed >= DONE_MS) {
    return {
      ...base,
      state: 'completed',
      progress: { phase: 'reading', found, processed: found },
      result: { stored: found, unparsed: 0, skipped: 0 },
      finishedAt: job.finishedAt,
    };
  }
  const progress =
    elapsed < LISTING_MS
      ? { phase: 'listing' as const, found: 0, processed: 0 }
      : elapsed < FOUND_MS
        ? { phase: 'listing' as const, found, processed: 0 }
        : { phase: 'reading' as const, found, processed: 2 };
  return { ...base, state: 'active', progress, result: null, finishedAt: null };
}

/** Starts the pretend sync, or reports the one already running. */
export function startSync(db: Db, month: string | null, now: number) {
  const running = db.sync && now - db.sync.startedAt < DONE_MS;
  if (running) return { ...syncStatus(db, now), alreadyQueued: true };
  db.sync = { startedAt: now, month, applied: false, finishedAt: null };
  return {
    state: 'waiting' as const,
    month,
    progress: null,
    result: null,
    error: null,
    finishedAt: null,
    alreadyQueued: false,
  };
}
