// The ledger's data, in memory, shared by every component (plain fetch through lib/api.ts, no
// data library). Each figure is cached under the key of the request it used to be (summary by
// range and account, counts by range, day and account, the list by its full query, ...), and
// filled from ONE `GET /api/dashboard` per view. Cached figures show at once; old ones are
// refreshed behind them (stale-while-revalidate).
//
// Two kinds of staleness keep today's look:
// - soft: older than STALE_MS, or touched by a local edit. Refreshed silently on the next visit.
// - hard: `reloadAll` (after a sync, ai tags, a retry). Shown while reloading, with the same
//   `loading` flag (the summary and the list dim) the old version-bump refetches had.

import { api, ApiError, errorMessage } from './api';
import { inRange, isDay, todayIst, type DayRange } from './day';
import { explicitRange, overviewMonthFor } from './range';
import type {
  Account,
  AiTagStatus,
  CategoriesResponse,
  Counts,
  DaysResponse,
  GoogleStatus,
  MonthsResponse,
  Overview,
  Summary,
  SyncStatus,
  Transaction,
} from './types';

export const CORE_PARTS = ['months', 'google', 'categories', 'accounts', 'sync', 'ai'] as const;
export type CorePart = (typeof CORE_PARTS)[number];

export interface CoreData {
  months: MonthsResponse;
  google: GoogleStatus;
  categories: CategoriesResponse;
  accounts: { accounts: Account[] };
  sync: SyncStatus;
  ai: AiTagStatus;
}

export interface ListPage {
  transactions: Transaction[];
  nextCursor: string | null;
}

export interface Sort {
  key: 'date' | 'vendor' | 'amount' | 'category';
  dir: 'asc' | 'desc';
}

/** What the page shows: everything a request needs. */
export interface View {
  /** Null on the first load without a usable ?from=&to= (the API resolves the default). */
  range: DayRange | null;
  /** The overview's month (follows the range); null while the range is unknown. */
  overviewMonth: string | null;
  accountId: string | null;
  day: string | null;
  untagged: boolean;
  incoming: boolean;
  group: string | null;
  sort: Sort | null;
}

/** Soft staleness: a cached figure older than this is refreshed silently when shown again. */
const STALE_MS = 60_000;

/**
 * At most this many figures are kept besides the core ones (about a dozen views: a view is five
 * figures). Past that, the least recently used go first. The figures on screen, the core and
 * anything being fetched are never evicted.
 */
const MAX_ENTRIES = 60;

interface Entry<T = unknown> {
  data: T;
  at: number;
  /** Bumped when the API refills it, not on local edits (the list resets its pages on it). */
  origin: number;
  soft: boolean;
  hard: boolean;
}

// ---- keys -------------------------------------------------------------------------------

const acct = (id: string | null) => id ?? '';
export const keys = {
  core: (p: CorePart) => p,
  overview: (month: string, accountId: string | null) => `overview|${month}|${acct(accountId)}`,
  summary: (r: DayRange, accountId: string | null) =>
    `summary|${r.from}|${r.to}|${acct(accountId)}`,
  days: (r: DayRange, accountId: string | null) => `days|${r.from}|${r.to}|${acct(accountId)}`,
  counts: (r: DayRange, day: string | null, accountId: string | null) =>
    `counts|${r.from}|${r.to}|${day ?? ''}|${acct(accountId)}`,
  list: (v: View & { range: DayRange }) => `list|${listQuery(v)}`,
};

/** The list's query string, in the order GET /transactions always had it. */
export function listQuery(v: View & { range: DayRange }): string {
  return [
    `from=${v.range.from}&to=${v.range.to}`,
    v.day ? `&day=${v.day}` : '',
    v.untagged ? '&untagged=1' : '',
    v.incoming ? '&incoming=1' : '',
    v.accountId ? `&accountId=${encodeURIComponent(v.accountId)}` : '',
    v.group ? `&group=${encodeURIComponent(v.group)}` : '',
    v.sort ? `&sort=${v.sort.key}&dir=${v.sort.dir}` : '',
  ].join('');
}

/** Every key a view shows. */
export function viewKeys(v: View & { range: DayRange; overviewMonth: string }) {
  return {
    overview: keys.overview(v.overviewMonth, v.accountId),
    summary: keys.summary(v.range, v.accountId),
    days: keys.days(v.range, v.accountId),
    counts: keys.counts(v.range, v.day, v.accountId),
    list: keys.list(v),
  };
}

// ---- the store --------------------------------------------------------------------------

const entries = new Map<string, Entry>();
const errors = new Map<string, string>();
/** Keys a request is currently fetching. */
const fetching = new Map<string, number>();
const inflight = new Map<string, Promise<void>>();
const listMore = new Map<string, { loading: boolean; error: string | null }>();
const listeners = new Set<() => void>();
let version = 0;
let origin = 0;
let viewRequest: { url: string; controller: AbortController } | null = null;
/** Keys the page shows now (null: not known yet). Filling other keys re-renders nothing. */
let watched: Set<string> | null = null;

function emit() {
  version += 1;
  for (const l of listeners) l();
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getVersion = () => version;

export function read<T>(key: string): Entry<T> | undefined {
  return entries.get(key) as Entry<T> | undefined;
}

export const errorOf = (key: string) => (fetching.has(key) ? null : (errors.get(key) ?? null));
export const isFetching = (key: string) => fetching.has(key);
export const moreState = (key: string) => listMore.get(key) ?? { loading: false, error: null };

function put(key: string, data: unknown) {
  origin += 1;
  // Delete first: a Map keeps insertion order, so a refilled figure counts as recently used.
  entries.delete(key);
  entries.set(key, { data, at: Date.now(), origin, soft: false, hard: false });
  errors.delete(key);
}

/** Marks a figure as just used (moves it to the young end of the Map's order). */
function touch(key: string) {
  const e = entries.get(key);
  if (!e) return;
  entries.delete(key);
  entries.set(key, e);
}

const CORE_KEYS = new Set<string>(CORE_PARTS);

/** Drops the least recently used figures past MAX_ENTRIES. */
function evict() {
  let excess = entries.size - CORE_KEYS.size - MAX_ENTRIES;
  for (const k of entries.keys()) {
    if (excess <= 0) return;
    if (CORE_KEYS.has(k) || watched?.has(k) || fetching.has(k)) continue;
    entries.delete(k);
    errors.delete(k);
    listMore.delete(k);
    excess -= 1;
  }
}

const needs = (key: string) => {
  const e = entries.get(key);
  if (errors.has(key) && !e?.hard) return false; // shown as an error until a retry
  return !e || e.hard || e.soft || Date.now() - e.at > STALE_MS;
};

interface Request {
  view: View;
  core: CorePart[];
  range: boolean;
  list: boolean;
}

function requestUrl(r: Request): string {
  const parts = [...r.core, ...(r.range ? ['range'] : []), ...(r.list ? ['list'] : [])];
  const v = r.view;
  // Without a range the API resolves the default; the other filters still apply.
  const query = v.range
    ? `&${listQuery(v as View & { range: DayRange })}`
    : listQuery({ ...v, range: { from: '', to: '' } }).slice('from=&to='.length);
  return `/dashboard?parts=${parts.join(',')}${query}`;
}

/** The keys a request will fill (unknown range: none yet, the answer names them). */
function requestKeys(r: Request): string[] {
  const out: string[] = r.core.map(keys.core);
  const v = r.view;
  if (v.range && v.overviewMonth) {
    const k = viewKeys(v as View & { range: DayRange; overviewMonth: string });
    if (r.range) out.push(k.overview, k.summary, k.days, k.counts);
    if (r.list) out.push(k.list);
  }
  return out;
}

interface DashboardAnswer extends Partial<CoreData> {
  range: DayRange;
  overview?: Overview;
  summary?: Summary;
  days?: DaysResponse;
  counts?: Counts;
  transactions?: ListPage;
}

function send(r: Request, signal?: AbortSignal): Promise<void> {
  const url = requestUrl(r);
  const existing = inflight.get(url);
  if (existing) return existing;
  const covered = requestKeys(r);
  for (const k of covered) fetching.set(k, (fetching.get(k) ?? 0) + 1);
  const release = () => {
    for (const k of covered) {
      const n = (fetching.get(k) ?? 1) - 1;
      if (n <= 0) fetching.delete(k);
      else fetching.set(k, n);
    }
  };
  const p = api<DashboardAnswer>(url, { signal })
    .then((a) => {
      release();
      const filled: string[] = [];
      const fill = (key: string, data: unknown) => {
        put(key, data);
        filled.push(key);
      };
      for (const part of CORE_PARTS) if (a[part] !== undefined) fill(keys.core(part), a[part]);
      const v = { ...r.view, range: a.range };
      if (a.overview) fill(keys.overview(a.overview.selected.month, v.accountId), a.overview);
      if (a.summary) fill(keys.summary(a.range, v.accountId), a.summary);
      if (a.days) fill(keys.days(a.range, v.accountId), a.days);
      if (a.counts) fill(keys.counts(a.range, v.day, v.accountId), a.counts);
      if (a.transactions) fill(keys.list(v), a.transactions);
      evict();
      // A prefetch of a view nobody shows yet changes nothing on screen.
      if (watched === null || filled.some((k) => watched?.has(k))) emit();
    })
    .catch((err: unknown) => {
      release();
      // Aborted: a newer view replaced it. 401: the session check sends the user to log in.
      if (signal?.aborted || (err instanceof ApiError && err.status === 401)) return;
      const message = errorMessage(err);
      const failed = covered.length ? covered : [keys.core('months')];
      for (const k of failed) {
        errors.set(k, message);
        const e = entries.get(k);
        if (e) e.hard = false;
      }
      emit();
    })
    .finally(() => {
      inflight.delete(url);
    });
  inflight.set(url, p);
  return p;
}

function plan(view: View, wantCore: boolean, missingOnly = false): Request | null {
  const need = missingOnly ? (key: string) => !entries.has(key) && !errors.has(key) : needs;
  const core = wantCore ? CORE_PARTS.filter((p) => need(keys.core(p))) : [];
  if (!view.range || !view.overviewMonth) {
    // The first load without a range: everything, and the API picks the default range.
    return { view, core: [...CORE_PARTS], range: true, list: true };
  }
  const k = viewKeys(view as View & { range: DayRange; overviewMonth: string });
  const range = [k.overview, k.summary, k.days, k.counts].some(need);
  const list = need(k.list);
  if (!core.length && !range && !list) return null;
  return { view, core, range, list };
}

/**
 * Makes sure everything `view` shows is cached and fresh, with at most one request. A newer
 * view aborts the previous view's request; identical requests are shared.
 */
export function ensure(view: View): void {
  watched =
    view.range && view.overviewMonth
      ? new Set([
          ...CORE_PARTS.map(keys.core),
          ...Object.values(viewKeys(view as View & { range: DayRange; overviewMonth: string })),
        ])
      : null;
  if (watched) for (const k of watched) touch(k);
  const r = plan(view, true);
  if (!r) return;
  const url = requestUrl(r);
  if (viewRequest && viewRequest.url !== url && inflight.has(viewRequest.url)) {
    viewRequest.controller.abort();
  }
  if (inflight.has(url)) return;
  const controller = new AbortController();
  viewRequest = { url, controller };
  void send(r, controller.signal);
}

/**
 * Warms a view the user is likely to open next (never aborted by view changes). Only what is
 * missing: a cached view that went stale is refreshed when it is shown, not here.
 */
export function prefetch(view: View): void {
  if (!view.range) return;
  const r = plan(view, false, true);
  if (r) void send(r);
}

/**
 * The view a URL opens with, before the months are known: the URL's own range (else the API's
 * default) and its filters. The ledger builds the same view on its first render.
 */
export function viewFromUrl(params: URLSearchParams, today = todayIst()): View {
  const range = explicitRange(params, today)?.range ?? null;
  const day = params.get('day');
  return {
    range,
    overviewMonth: range ? overviewMonthFor(range, today) : null,
    accountId: params.get('account'),
    day: isDay(day) && (range === null || inRange(day, range)) ? day : null,
    untagged: params.get('untagged') === '1',
    incoming: params.get('incoming') === '1',
    group: params.get('group'),
    sort: null,
  };
}

/**
 * The first dashboard request, started next to the session check (or right after signing in)
 * so it runs in parallel with it instead of after the ledger mounts. The ledger's own first
 * request is the same one and joins it.
 */
export function preload(search: string): void {
  if (entries.size === 0 && inflight.size === 0) ensure(viewFromUrl(new URLSearchParams(search)));
}

/** Refreshes parts of the current view silently (no dimming), e.g. after a tag. */
export function refresh(view: View, core: CorePart[], range: boolean): void {
  if (!view.range || !view.overviewMonth) return;
  void send({ view, core, range, list: false });
}

/** Everything is refetched; the current figures stay on screen, dimmed where they dimmed. */
export function reloadAll(current: string[]): void {
  const keep = new Set(current);
  for (const k of [...entries.keys()]) {
    const e = entries.get(k);
    if (!e) continue;
    if (keep.has(k) || (CORE_PARTS as readonly string[]).includes(k)) e.hard = true;
    else entries.delete(k);
  }
  errors.clear();
  listMore.clear();
  emit();
}

/** Marks entries for a silent refresh when they are next shown. */
export function markSoft(match: (key: string) => boolean): void {
  for (const [k, e] of entries) if (match(k)) e.soft = true;
}

/** A retry after an error: those keys load again. */
export function retry(keysToRetry: string[]): void {
  for (const k of keysToRetry) {
    errors.delete(k);
    const e = entries.get(k);
    if (e) e.hard = true;
  }
  emit();
}

/** Signing in or out: another user's data must never show. */
export function clear(): void {
  viewRequest?.controller.abort();
  viewRequest = null;
  entries.clear();
  errors.clear();
  listMore.clear();
  emit();
}

// ---- local edits ------------------------------------------------------------------------

/** Replaces cached data in place (an optimistic edit); the origin stays, so pages are kept. */
export function patch<T>(key: string, update: (data: T) => T | null): void {
  const e = entries.get(key) as Entry<T> | undefined;
  if (!e) return;
  const next = update(e.data);
  if (next === null || next === e.data) return;
  entries.set(key, { ...e, data: next });
}

export function forEachEntry(prefix: string, fn: (key: string) => void): void {
  for (const k of [...entries.keys()]) if (k.startsWith(prefix)) fn(k);
}

export const notify = emit;

/** Next page of a cached list, appended to its entry (GET /transactions with the cursor). */
export function loadMore(key: string): void {
  const e = entries.get(key) as Entry<ListPage> | undefined;
  const state = listMore.get(key);
  if (!e || e.data.nextCursor === null || state?.loading) return;
  const from = e.origin;
  const cursor = e.data.nextCursor;
  listMore.set(key, { loading: true, error: null });
  emit();
  const query = key.slice('list|'.length);
  api<ListPage>(`/transactions?${query}&cursor=${encodeURIComponent(cursor)}`).then(
    (page) => {
      const now = entries.get(key) as Entry<ListPage> | undefined;
      listMore.set(key, { loading: false, error: null });
      // A newer first page replaced the list meanwhile: drop this stale page.
      if (now?.origin === from) {
        const seen = new Set(now.data.transactions.map((t) => t.id));
        entries.set(key, {
          ...now,
          data: {
            transactions: [
              ...now.data.transactions,
              ...page.transactions.filter((t) => !seen.has(t.id)),
            ],
            nextCursor: page.nextCursor,
          },
        });
      }
      emit();
    },
    (err: unknown) => {
      listMore.set(key, { loading: false, error: errorMessage(err) });
      emit();
    },
  );
}

/** Runs `fn` when the browser is idle (soon after first paint); returns a cancel function. */
export function whenIdle(fn: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 2000 });
    return () => {
      window.cancelIdleCallback(id);
    };
  }
  const id = window.setTimeout(fn, 200);
  return () => {
    window.clearTimeout(id);
  };
}
