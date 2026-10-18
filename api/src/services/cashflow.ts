import { moneyToString } from '../lib/money.js';
import { dayRange } from '../lib/day.js';
import { monthRange, toDateOnly } from '../lib/month.js';
import { prisma, Prisma } from '../lib/prisma.js';

/**
 * THE definition of money in and money out. The overview (chart and stat row) and the
 * summary's "spent" total all come from this one function, so they can never disagree.
 *
 * - incoming = CREDIT payments whose category kind is not MOVEMENT (untagged credits count).
 * - outgoing = EVERY DEBIT payment, MOVEMENT included (untagged debits count). Money that
 *   leaves for savings, investments or a transfer is still money out. This is the summary's
 *   "spent" total (`spentForRange`) and the heatmap's days (`spentByDay`).
 * - net      = incoming - outgoing.
 *
 * Only a MOVEMENT credit (a transfer back in, a returned loan) is left out, so moving money
 * between your own accounts never reads as income. A payment's kind is its group's kind (a
 * subcategory rolls up to its root), the same rule the summary uses.
 */
export interface CashflowMonth {
  /** YYYY-MM */
  month: string;
  incoming: Prisma.Decimal;
  outgoing: Prisma.Decimal;
  net: Prisma.Decimal;
  /** How many payments make up incoming / outgoing (same rules as the amounts). */
  incomingCount: number;
  outgoingCount: number;
}

interface Row {
  month: string;
  incoming: string;
  outgoing: string;
  incoming_count: number;
  outgoing_count: number;
}

/**
 * The payments that count toward in and out: everything in [start, end) (date-only, IST days,
 * `end` exclusive) for the user and optional account, minus MOVEMENT credits. A payment's kind is its
 * group's kind. Untagged payments have no kind and always count. Every query below reads this
 * one CTE, so the month rows, a range's "spent" and the per-day heatmap can never disagree.
 */
function flowsCte(userId: string, start: string, end: string, accountId: string | null) {
  return Prisma.sql`
    flows AS (
      SELECT t."txnDate", t.direction, t.amount, t."categoryId"
      FROM "Transaction" t
      LEFT JOIN "Category" c ON c.id = t."categoryId"
      LEFT JOIN "Category" g ON g.id = c."parentId"
      WHERE t."userId" = ${userId}
        AND t."txnDate" >= ${start}::date
        AND t."txnDate" < ${end}::date
        AND (${accountId}::text IS NULL OR t."accountId" = ${accountId}::text)
        AND (t.direction = 'DEBIT'
          OR COALESCE(g.kind, c.kind) IS DISTINCT FROM 'MOVEMENT'::"CategoryKind")
    )`;
}

/**
 * One row per calendar month from `from` to `to` (inclusive, YYYY-MM, oldest first),
 * zero-filled for months without payments. One grouped query over generate_series.
 * With `accountId`, only payments from that account or card count.
 */
export async function cashflowByMonth(
  userId: string,
  from: string,
  to: string,
  accountId: string | null = null,
): Promise<CashflowMonth[]> {
  const start = toDateOnly(monthRange(from).gte);
  const end = toDateOnly(monthRange(to).lt);
  const rows = await prisma.$queryRaw<Row[]>`
    WITH months AS (
      SELECT m::date AS first_day, (m + interval '1 month')::date AS next_first
      FROM generate_series(${start}::date, ${end}::date - interval '1 day', interval '1 month') AS m
    ),
    ${flowsCte(userId, start, end, accountId)}
    SELECT to_char(months.first_day, 'YYYY-MM') AS month,
           COALESCE(sum(f.amount) FILTER (WHERE f.direction = 'CREDIT'), 0)::text AS incoming,
           COALESCE(sum(f.amount) FILTER (WHERE f.direction = 'DEBIT'), 0)::text AS outgoing,
           (count(f.amount) FILTER (WHERE f.direction = 'CREDIT'))::int AS incoming_count,
           (count(f.amount) FILTER (WHERE f.direction = 'DEBIT'))::int AS outgoing_count
    FROM months
    LEFT JOIN flows f ON f."txnDate" >= months.first_day AND f."txnDate" < months.next_first
    GROUP BY months.first_day
    ORDER BY months.first_day`;

  return rows.map((r) => {
    const incoming = new Prisma.Decimal(r.incoming);
    const outgoing = new Prisma.Decimal(r.outgoing);
    return {
      month: r.month,
      incoming,
      outgoing,
      net: incoming.minus(outgoing),
      incomingCount: r.incoming_count,
      outgoingCount: r.outgoing_count,
    };
  });
}

/**
 * "Spent" for a range of IST days (`from` and `to` inclusive, YYYY-MM-DD): the summary hero.
 * Same rows as the month's "out".
 */
export async function spentForRange(
  userId: string,
  from: string,
  to: string,
  accountId: string | null = null,
): Promise<Prisma.Decimal> {
  const { gte, lt } = dayRange(from, to);
  const [row] = await prisma.$queryRaw<{ spent: string }[]>`
    WITH ${flowsCte(userId, toDateOnly(gte), toDateOnly(lt), accountId)}
    SELECT COALESCE(sum(amount) FILTER (WHERE direction = 'DEBIT'), 0)::text AS spent
    FROM flows`;
  return new Prisma.Decimal(row?.spent ?? 0);
}

export interface SpentDay {
  /** YYYY-MM-DD, an IST day. */
  date: string;
  /** Same definition as `spentForRange`, so the days of a range add up to its hero. */
  spent: Prisma.Decimal;
  /** Any payment that day (either direction) without a category. */
  hasUntagged: boolean;
  /**
   * Every payment that day: both directions, MOVEMENT included, the same set as the
   * transactions header's "N payments", so the days add up to it.
   */
  count: number;
}

/**
 * "Spent" and the payment count per IST day of the range, for the heatmap. Sparse: only days
 * with a payment come back; the client fills the rest with zero.
 */
export async function spentByDay(
  userId: string,
  from: string,
  to: string,
  accountId: string | null = null,
): Promise<SpentDay[]> {
  const { gte, lt } = dayRange(from, to);
  const [start, end] = [toDateOnly(gte), toDateOnly(lt)];
  const [spent, counts] = await Promise.all([
    prisma.$queryRaw<{ date: string; spent: string; has_untagged: boolean }[]>`
      WITH ${flowsCte(userId, start, end, accountId)}
      SELECT to_char("txnDate", 'YYYY-MM-DD') AS date,
             COALESCE(sum(amount) FILTER (WHERE direction = 'DEBIT'), 0)::text AS spent,
             bool_or("categoryId" IS NULL) AS has_untagged
      FROM flows
      GROUP BY "txnDate"`,
    prisma.$queryRaw<{ date: string; count: number }[]>`
      SELECT to_char("txnDate", 'YYYY-MM-DD') AS date, count(*)::int AS count
      FROM "Transaction"
      WHERE "userId" = ${userId}
        AND "txnDate" >= ${start}::date
        AND "txnDate" < ${end}::date
        AND (${accountId}::text IS NULL OR "accountId" = ${accountId}::text)
      GROUP BY "txnDate"`,
  ]);
  const byDate = new Map(spent.map((r) => [r.date, r]));
  // Every day with a payment has a count; a day of only MOVEMENT credits has no "spent" row.
  return counts
    .map((c) => {
      const s = byDate.get(c.date);
      return {
        date: c.date,
        spent: new Prisma.Decimal(s?.spent ?? 0),
        hasUntagged: s?.has_untagged ?? false,
        count: c.count,
      };
    })
    .sort((x, y) => x.date.localeCompare(y.date));
}

/** One month's cash flow (zero-filled). */
export async function cashflowForMonth(
  userId: string,
  month: string,
  accountId: string | null = null,
): Promise<CashflowMonth> {
  const [row] = await cashflowByMonth(userId, month, month, accountId);
  if (!row) throw new Error(`cashflowByMonth returned no row for ${month}`);
  return row;
}

/** Amounts as two-decimal strings for the wire. */
export function cashflowToWire(c: CashflowMonth) {
  return {
    month: c.month,
    incoming: moneyToString(c.incoming),
    outgoing: moneyToString(c.outgoing),
    net: moneyToString(c.net),
    incomingCount: c.incomingCount,
    outgoingCount: c.outgoingCount,
  };
}
