// The browser demo's "API": `handle(path, method, body)` answers the requests `lib/api.ts` would
// send, from an in-memory copy of the shared demo ledger. A build with VITE_STATIC_DEMO=true
// routes every request here, so the demo runs with no backend at all.
//
// Only what the demo user can reach is implemented, with the API's own wire shapes, validation
// rules and error codes. Accounts, Gmail and real sync are refused the way the API refuses them
// for the demo user.

import { ApiError } from '@/lib/api';
import { isDay, todayIst } from '@/lib/day';
import type { DayRange } from '@/lib/day';
import { defaultRange, isMonthRange } from '@/lib/range';
import type { GoogleStatus, User } from '@/lib/types';
import {
  accountsFor,
  categoryTreeFor,
  countsFor,
  daysFor,
  listWindow,
  monthsFor,
  overviewFor,
  summaryFor,
} from './figures';
import {
  defaultDir,
  listTransactions,
  MAX_PAGE_SIZE,
  PAGE_SIZE,
  SORT_KEYS,
  type ListFilter,
  type SortKey,
} from './list';
import { seedDb, type Db } from './state';
import {
  createCategory,
  idleAi,
  quips,
  relatedCount,
  renameAccount,
  settleSync,
  startSync,
  syncStatus,
  tagTransaction,
} from './write';

const DEMO_USER: User = { id: 'demo', email: 'demo@haven.local', isDemo: true };
const SESSION_KEY = 'haven.demo.session';

let db: Db | null = null;
const getDb = (): Db => (db ??= seedDb());

// The session is a flag that survives a reload of the tab, like the API's cookie does.
function signedIn(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return memorySession;
  }
}
let memorySession = false;
function setSignedIn(on: boolean): void {
  memorySession = on;
  try {
    if (on) sessionStorage.setItem(SESSION_KEY, '1');
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage is blocked: the flag lives in memory for this page.
  }
}

const bad = (message: string) => new ApiError(400, 'invalid_request', message);
const notFound = () => new ApiError(404, 'not_found', 'There is nothing at that address.');

function dayParam(q: URLSearchParams, name: string): string | null {
  const v = q.get(name);
  if (v === null) return null;
  if (!isDay(v)) throw bad('Dates must look like YYYY-MM-DD.');
  return v;
}

/** `?from=&to=`, validated like the API's: `to` may not pass today, `from` may not follow it. */
function rangeParam(q: URLSearchParams, today: string): DayRange {
  const from = dayParam(q, 'from');
  const to = dayParam(q, 'to');
  if (from === null || to === null) throw bad('Send a range: from and to.');
  if (from > to) throw bad('The range must start on or before the day it ends.');
  const clamped = to > today ? today : to;
  if (from > clamped) throw bad('The range cannot start after today.');
  return { from, to: clamped };
}

/** The filters the dashboard and the list share. */
function listParams(
  q: URLSearchParams,
  range: DayRange,
): { filter: ListFilter; sort: SortKey; dir: 'asc' | 'desc' } {
  const sortRaw = q.get('sort') ?? 'date';
  if (!SORT_KEYS.includes(sortRaw as SortKey))
    throw bad('Sort by date, vendor, amount or category.');
  const sort = sortRaw as SortKey;
  const dirRaw = q.get('dir');
  if (dirRaw !== null && dirRaw !== 'asc' && dirRaw !== 'desc')
    throw bad('Direction is asc or desc.');
  const flag = (name: string) => {
    const v = q.get(name);
    if (v !== null && v !== '0' && v !== '1') throw bad(`${name} is 0 or 1.`);
    return v === '1';
  };
  return {
    filter: {
      window: listWindow(range.from, range.to, dayParam(q, 'day')),
      untagged: flag('untagged'),
      incoming: flag('incoming'),
      accountId: q.get('accountId'),
      groupId: q.get('group'),
    },
    sort,
    dir: dirRaw ?? defaultDir(sort),
  };
}

const CORE = ['months', 'google', 'categories', 'accounts', 'sync', 'ai'] as const;
const GROUPS: Record<string, readonly string[]> = { core: CORE, range: ['range'], list: ['list'] };
const NAMES = new Set<string>([...CORE, 'range', 'list']);

const GOOGLE_OFF: GoogleStatus = {
  connected: false,
  googleEmail: null,
  status: null,
  lastSyncAt: null,
};

/** `GET /dashboard`: everything the ledger's first paint needs, in the API's own shape. */
function dashboard(d: Db, q: URLSearchParams, today: string, now: number) {
  const parts = new Set<string>();
  for (const p of (q.get('parts') ?? 'core,range,list').split(',').filter(Boolean)) {
    const members = GROUPS[p] ?? (NAMES.has(p) ? [p] : null);
    if (!members) throw bad(`Unknown part "${p}".`);
    for (const m of members) parts.add(m);
  }
  const accountId = q.get('accountId');
  const hasRange = q.has('from') || q.has('to');
  const monthsData = parts.has('months') || !hasRange ? monthsFor(d, null) : null;
  const range = hasRange
    ? rangeParam(q, today)
    : defaultRange(
        today,
        (monthsData as NonNullable<typeof monthsData>).months.map((m) => m.month),
      );
  const { from, to } = range;
  const day = dayParam(q, 'day');

  const out: Record<string, unknown> = { range: { from, to } };
  if (parts.has('months')) out.months = monthsData;
  if (parts.has('google')) out.google = GOOGLE_OFF;
  if (parts.has('categories')) out.categories = categoryTreeFor(d);
  if (parts.has('accounts')) out.accounts = accountsFor(d);
  if (parts.has('sync')) out.sync = syncStatus(d, now);
  if (parts.has('ai')) out.ai = idleAi();
  if (parts.has('range')) {
    out.overview = overviewFor(
      d,
      (isMonthRange(range, today) ? from : to).slice(0, 7),
      accountId,
      today,
    );
    out.summary = summaryFor(d, from, to, accountId);
    out.days = daysFor(d, from, to, accountId);
    out.counts = countsFor(d, from, to, day, accountId);
  }
  if (parts.has('list')) {
    const { filter, sort, dir } = listParams(q, range);
    out.transactions = listTransactions(d, filter, sort, dir, undefined);
  }
  return out;
}

const demoForbidden = () => new ApiError(403, 'demo_forbidden', 'Gmail is turned off in the demo.');

type Body = Record<string, unknown>;

function route(method: string, path: string, q: URLSearchParams, body: Body): unknown {
  const seg = path.split('/').filter(Boolean);
  const now = Date.now();
  const today = todayIst();

  if (seg[0] === 'auth') {
    if (method === 'POST' && seg[1] === 'demo') {
      getDb();
      setSignedIn(true);
      return { user: DEMO_USER };
    }
    if (method === 'GET' && seg[1] === 'me') {
      if (!signedIn()) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
      return { user: DEMO_USER };
    }
    if (method === 'POST' && seg[1] === 'logout') {
      setSignedIn(false);
      return undefined;
    }
    if (method === 'POST' && (seg[1] === 'login' || seg[1] === 'register')) {
      throw new ApiError(
        403,
        'static_demo',
        'this preview has no accounts. open the demo instead.',
      );
    }
    throw notFound();
  }

  if (!signedIn()) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
  const d = getDb();
  settleSync(d, now);

  if (seg[0] === 'dashboard' && method === 'GET') return dashboard(d, q, today, now);

  if (seg[0] === 'transactions') {
    if (seg.length === 1 && method === 'GET') {
      const range = rangeParam(q, today);
      const { filter, sort, dir } = listParams(q, range);
      const limit = q.get('limit');
      const size = limit === null ? PAGE_SIZE : Number(limit);
      if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
        throw bad(`Ask for 1 to ${String(MAX_PAGE_SIZE)} rows.`);
      }
      return listTransactions(d, filter, sort, dir, q.get('cursor') ?? undefined, size);
    }
    const id = seg[1];
    if (id && seg[2] === 'related' && method === 'GET') return relatedCount(d, id);
    if (id && seg.length === 2 && method === 'PATCH') {
      return tagTransaction(d, id, {
        categoryId:
          typeof body.categoryId === 'string' || body.categoryId === null
            ? body.categoryId
            : undefined,
        note: typeof body.note === 'string' || body.note === null ? body.note : undefined,
        applyToVendor: typeof body.applyToVendor === 'boolean' ? body.applyToVendor : undefined,
      });
    }
  }

  if (seg[0] === 'categories' && seg.length === 1 && method === 'POST') {
    return { category: createCategory(d, body) };
  }
  if (seg[0] === 'accounts' && seg[1] && method === 'PATCH') return renameAccount(d, seg[1], body);

  if (seg[0] === 'stats' && seg[1] === 'quips' && method === 'GET') {
    const month = q.get('month');
    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
      throw bad('Month must look like YYYY-MM.');
    return quips(d, month);
  }

  if (seg[0] === 'sync') {
    if (seg.length === 1 && method === 'POST') {
      const month = typeof body.month === 'string' ? body.month : null;
      if (month !== null && month > today.slice(0, 7)) {
        throw bad('You cannot sync a month that has not happened yet.');
      }
      return startSync(d, month, now);
    }
    if (seg[1] === 'status' && method === 'GET') return syncStatus(d, now);
    if (seg[1] === 'ai' && seg[2] === 'status' && method === 'GET') return idleAi();
    if (seg[1] === 'relink') throw demoForbidden();
  }

  if (seg[0] === 'google') throw demoForbidden();

  throw notFound();
}

/** Answers one API request. The result is a copy: callers may keep and change it. */
export function handle(path: string, method: string, body: unknown): Promise<unknown> {
  try {
    const url = new URL(path, 'http://demo.invalid');
    const out = route(method, url.pathname, url.searchParams, (body ?? {}) as Body);
    return Promise.resolve(out === undefined ? undefined : structuredClone(out));
  } catch (err) {
    return Promise.reject(err instanceof Error ? err : new Error(String(err)));
  }
}
