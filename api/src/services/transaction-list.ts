import { z } from 'zod';
import { HttpError } from '../lib/errors.js';
import { prisma, Prisma } from '../lib/prisma.js';
import {
  serializeTransactionRow,
  type TransactionRow,
  type WireTransaction,
} from '../lib/serialize.js';

/**
 * The transactions list, one page at a time. Keyset ("seek") pagination: the cursor carries the
 * last row's sort values, so a page never skips or repeats rows when rows are tagged, added or
 * removed between pages (offsets would). Sorting happens here, not in the browser, because the
 * browser only ever holds the pages it has scrolled to.
 */

export const PAGE_SIZE = 50;
/** The most rows one page may ask for (the spreadsheet export reads the list in big pages). */
export const MAX_PAGE_SIZE = 500;

export const sortParam = z.enum(['date', 'vendor', 'amount', 'category']).default('date');
export const dirParam = z.enum(['asc', 'desc']).optional();
export type SortKey = z.infer<typeof sortParam>;

export interface ListFilter {
  userId: string;
  /** [gte, lt) over the date-only `txnDate` column. */
  start: Date;
  end: Date;
  untagged: boolean;
  incoming: boolean;
  accountId: string | null;
  groupId: string | null;
}

/** One sort column: the SQL expression, the Postgres type its cursor value is cast back to. */
interface Column {
  expr: Prisma.Sql;
  type: 'date' | 'timestamp' | 'numeric' | 'text' | 'int';
  dir: 'asc' | 'desc';
}

/**
 * The ORDER BY for each header. `id` always breaks ties (ascending), so the order is total and
 * the keyset is exact. A category sort keeps untagged rows last in both directions.
 */
function columns(sort: SortKey, dir: 'asc' | 'desc'): Column[] {
  const id: Column = { expr: Prisma.sql`t.id`, type: 'text', dir: 'asc' };
  switch (sort) {
    case 'date':
      return [
        { expr: Prisma.sql`t."txnDate"`, type: 'date', dir },
        { expr: Prisma.sql`t."receivedAt"`, type: 'timestamp', dir },
        id,
      ];
    case 'amount':
      return [{ expr: Prisma.sql`t.amount`, type: 'numeric', dir }, id];
    case 'vendor':
      return [{ expr: Prisma.sql`lower(t.merchant)`, type: 'text', dir }, id];
    case 'category':
      return [
        { expr: Prisma.sql`(c.name IS NULL)::int`, type: 'int', dir: 'asc' },
        { expr: Prisma.sql`lower(COALESCE(c.name, ''))`, type: 'text', dir },
        id,
      ];
  }
}

/** The first page sorts newest first by date; every other header starts ascending. */
export function defaultDir(sort: SortKey): 'asc' | 'desc' {
  return sort === 'date' ? 'desc' : 'asc';
}

const cast = (value: string, type: Column['type']) => {
  switch (type) {
    case 'date':
      return Prisma.sql`${value}::date`;
    case 'timestamp':
      return Prisma.sql`${value}::timestamp`;
    case 'numeric':
      return Prisma.sql`${value}::numeric`;
    case 'int':
      return Prisma.sql`${value}::int`;
    case 'text':
      return Prisma.sql`${value}::text`;
  }
};

/** Rows strictly after the cursor in the given order: (a > x) OR (a = x AND b > y) OR ... */
function after(cols: Column[], values: string[]): Prisma.Sql {
  const branches = cols.map((col, i) => {
    const equal = cols
      .slice(0, i)
      .map((c, j) => Prisma.sql`${c.expr} = ${cast(values[j] ?? '', c.type)}`);
    const op = Prisma.raw(col.dir === 'asc' ? '>' : '<');
    const step = Prisma.sql`${col.expr} ${op} ${cast(values[i] ?? '', col.type)}`;
    return Prisma.sql`(${Prisma.join([...equal, step], ' AND ')})`;
  });
  return Prisma.sql`(${Prisma.join(branches, ' OR ')})`;
}

function encodeCursor(values: string[]): string {
  return Buffer.from(JSON.stringify(values)).toString('base64url');
}

function decodeCursor(cursor: string, length: number): string[] {
  try {
    const values: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (
      Array.isArray(values) &&
      values.length === length &&
      values.every((v) => typeof v === 'string')
    ) {
      return values;
    }
  } catch {
    // Falls through to the error below.
  }
  throw new HttpError(
    400,
    'That page link is out of date. Reload the list to start again.',
    'bad_cursor',
  );
}

/** The columns `serializeTransactionRow` reads, for a query over t, c, g (the group) and a. */
export const TRANSACTION_ROW_COLUMNS = Prisma.sql`
  t.id, t.direction, t.amount::text AS amount, t."accountId",
  a.bank AS account_bank, a.kind AS account_kind, a.last4 AS account_last4,
  a.nickname AS account_nickname,
  t.vpa, t."upiRef", t.merchant, t."merchantKey",
  to_char(t."txnDate", 'YYYY-MM-DD') AS "txnDate",
  to_char(t."receivedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "receivedAt",
  t.note, t."categoryId", c.name AS category_name, c.icon AS category_icon,
  g.id AS group_id, g.name AS group_name, g.icon AS group_icon, t."taggedBy"`;

/**
 * One page in ONE round trip: the keyset page and everything the row shows (category, its
 * group, the account), joined, with only the columns the UI reads. Rows come back wire-ready.
 */
export async function listTransactions(
  filter: ListFilter,
  sort: SortKey,
  dir: 'asc' | 'desc',
  cursor: string | undefined,
  pageSize: number = PAGE_SIZE,
): Promise<{ transactions: WireTransaction[]; nextCursor: string | null }> {
  const cols = columns(sort, dir);
  const where = [
    Prisma.sql`t."userId" = ${filter.userId}`,
    Prisma.sql`t."txnDate" >= ${filter.start}::date`,
    Prisma.sql`t."txnDate" < ${filter.end}::date`,
  ];
  if (filter.untagged) where.push(Prisma.sql`t."categoryId" IS NULL`);
  if (filter.incoming) where.push(Prisma.sql`t.direction = 'CREDIT'`);
  if (filter.accountId) where.push(Prisma.sql`t."accountId" = ${filter.accountId}`);
  if (filter.groupId) {
    where.push(Prisma.sql`(c.id = ${filter.groupId} OR c."parentId" = ${filter.groupId})`);
  }
  if (cursor !== undefined) where.push(after(cols, decodeCursor(cursor, cols.length)));

  const keys = cols.map((c, i) => Prisma.sql`(${c.expr})::text AS ${Prisma.raw(`k${String(i)}`)}`);
  const keyNames = cols.map((_, i) => Prisma.raw(`page.k${String(i)}`));
  const order = cols.map((c) => Prisma.sql`${c.expr} ${Prisma.raw(c.dir.toUpperCase())}`);
  // One statement, two stages: the keyset page is found on narrow rows (the sort can touch the
  // whole range), then only its rows are joined to everything the row shows. One more row than
  // a page tells whether another page exists.
  const rows = await prisma.$queryRaw<(TransactionRow & Record<string, string | null>)[]>`
    WITH page AS (
      SELECT t.id, ${Prisma.join(keys)}
      FROM "Transaction" t
      LEFT JOIN "Category" c ON c.id = t."categoryId"
      WHERE ${Prisma.join(where, ' AND ')}
      ORDER BY ${Prisma.join(order)}
      LIMIT ${pageSize + 1}
    )
    SELECT ${TRANSACTION_ROW_COLUMNS}, ${Prisma.join(keyNames)}
    FROM page
    JOIN "Transaction" t ON t.id = page.id
    LEFT JOIN "Category" c ON c.id = t."categoryId"
    LEFT JOIN "Category" g ON g.id = c."parentId"
    LEFT JOIN "Account" a ON a.id = t."accountId"
    ORDER BY ${Prisma.join(order)}`;

  const page = rows.slice(0, pageSize);
  const last = page.at(-1);
  const nextCursor =
    rows.length > pageSize && last
      ? encodeCursor(cols.map((_, i) => last[`k${String(i)}`] ?? ''))
      : null;
  return { transactions: page.map(serializeTransactionRow), nextCursor };
}
