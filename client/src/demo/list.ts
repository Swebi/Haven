// The transactions list over the in-memory demo, one page at a time, like
// `api/src/services/transaction-list.ts`: the same sort columns (with `id` breaking ties so the
// order is total), and keyset ("seek") pagination, so a page never skips or repeats rows when
// rows are tagged between pages.

import { ApiError } from '@/lib/api';
import type { ListPage, Sort } from '@/lib/ledgerStore';
import { listWindow, matches, wireTxn, type Window } from './figures';
import type { Db, Txn } from './state';

export const PAGE_SIZE = 50;
/** The most rows one page may ask for (the spreadsheet export reads the list in big pages). */
export const MAX_PAGE_SIZE = 500;

export type SortKey = Sort['key'];
export const SORT_KEYS: readonly SortKey[] = ['date', 'vendor', 'amount', 'category'];

export interface ListFilter {
  window: Window;
  untagged: boolean;
  incoming: boolean;
  accountId: string | null;
  groupId: string | null;
}

type Key = string | number;
interface Column {
  dir: 'asc' | 'desc';
}

/** The first page sorts newest first by date; every other header starts ascending. */
export function defaultDir(sort: SortKey): 'asc' | 'desc' {
  return sort === 'date' ? 'desc' : 'asc';
}

/** The ORDER BY of each header. `id` always ends it (ascending), so the keyset is exact. */
function columns(sort: SortKey, dir: 'asc' | 'desc'): Column[] {
  switch (sort) {
    case 'date':
      return [{ dir }, { dir }, { dir: 'asc' }];
    case 'amount':
    case 'vendor':
      return [{ dir }, { dir: 'asc' }];
    case 'category':
      // Untagged rows stay last in both directions.
      return [{ dir: 'asc' }, { dir }, { dir: 'asc' }];
  }
}

/** The values a row sorts by, one per column. */
function keysOf(db: Db, t: Txn, sort: SortKey): Key[] {
  switch (sort) {
    case 'date':
      return [t.txnDate, t.receivedAt, t.id];
    case 'amount':
      return [t.paise, t.id];
    case 'vendor':
      return [t.merchant.toLowerCase(), t.id];
    case 'category': {
      const name = t.categoryId ? (db.cats.get(t.categoryId)?.name ?? null) : null;
      return [name === null ? 1 : 0, (name ?? '').toLowerCase(), t.id];
    }
  }
}

function compare(cols: Column[], a: Key[], b: Key[]): number {
  for (const [i, col] of cols.entries()) {
    const x = a[i] as Key;
    const y = b[i] as Key;
    const c = x < y ? -1 : x > y ? 1 : 0;
    if (c !== 0) return col.dir === 'asc' ? c : -c;
  }
  return 0;
}

function decodeCursor(cursor: string, length: number): Key[] {
  try {
    const values: unknown = JSON.parse(cursor);
    if (
      Array.isArray(values) &&
      values.length === length &&
      values.every((v) => typeof v === 'string' || typeof v === 'number')
    ) {
      return values;
    }
  } catch {
    // Falls through to the error below.
  }
  throw new ApiError(
    400,
    'bad_cursor',
    'That page link is out of date. Reload the list to start again.',
  );
}

export function listTransactions(
  db: Db,
  filter: ListFilter,
  sort: SortKey,
  dir: 'asc' | 'desc',
  cursor: string | undefined,
  pageSize: number = PAGE_SIZE,
): ListPage {
  const cols = columns(sort, dir);
  const after = cursor === undefined ? null : decodeCursor(cursor, cols.length);

  const rows: { t: Txn; keys: Key[] }[] = [];
  for (const t of db.txns) {
    if (!matches(t, filter.window, filter.accountId)) continue;
    if (filter.untagged && t.categoryId !== null) continue;
    if (filter.incoming && t.direction !== 'CREDIT') continue;
    if (filter.groupId !== null) {
      const c = t.categoryId ? db.cats.get(t.categoryId) : undefined;
      if (!c || (c.id !== filter.groupId && c.parentId !== filter.groupId)) continue;
    }
    const keys = keysOf(db, t, sort);
    if (after && compare(cols, keys, after) <= 0) continue;
    rows.push({ t, keys });
  }
  rows.sort((a, b) => compare(cols, a.keys, b.keys));

  const page = rows.slice(0, pageSize);
  const last = page.at(-1);
  return {
    transactions: page.map((r) => wireTxn(db, r.t)),
    nextCursor: rows.length > pageSize && last ? JSON.stringify(last.keys) : null,
  };
}

export { listWindow };
