import { moneyToString } from '../lib/money.js';
import { monthRange, toDateOnly } from '../lib/month.js';
import { prisma, Prisma } from '../lib/prisma.js';

/**
 * THE definition of money in and money out. The overview (stat blocks and chart) and the
 * summary's "spent" total all come from this one function, so they can never disagree.
 *
 * - incoming = CREDIT payments whose category kind is not MOVEMENT (untagged credits count).
 * - outgoing = DEBIT payments whose category kind is not MOVEMENT (untagged debits count).
 *   This is the summary's "spent" total.
 * - net      = incoming - outgoing.
 *
 * MOVEMENT (self transfer, savings, investment, lent, return) is money moved, not earned or
 * spent, and is excluded from all three. A payment's kind is its group's kind (a subcategory
 * rolls up to its root), the same rule the summary uses.
 */
export interface CashflowMonth {
  /** YYYY-MM */
  month: string;
  incoming: Prisma.Decimal;
  outgoing: Prisma.Decimal;
  net: Prisma.Decimal;
  incomingCount: number;
  outgoingCount: number;
  /** The part of incoming / outgoing that is still untagged. */
  incomingUntagged: Prisma.Decimal;
  outgoingUntagged: Prisma.Decimal;
}

interface Row {
  month: string;
  incoming: string;
  outgoing: string;
  incoming_count: number;
  outgoing_count: number;
  incoming_untagged: string;
  outgoing_untagged: string;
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
    flows AS (
      SELECT t."txnDate", t.direction, t.amount, t."categoryId"
      FROM "Transaction" t
      LEFT JOIN "Category" c ON c.id = t."categoryId"
      LEFT JOIN "Category" g ON g.id = c."parentId"
      WHERE t."userId" = ${userId}
        AND t."txnDate" >= ${start}::date
        AND t."txnDate" < ${end}::date
        AND (${accountId}::text IS NULL OR t."accountId" = ${accountId}::text)
        AND COALESCE(g.kind, c.kind) IS DISTINCT FROM 'MOVEMENT'::"CategoryKind"
    )
    SELECT to_char(months.first_day, 'YYYY-MM') AS month,
           COALESCE(sum(f.amount) FILTER (WHERE f.direction = 'CREDIT'), 0)::text AS incoming,
           COALESCE(sum(f.amount) FILTER (WHERE f.direction = 'DEBIT'), 0)::text AS outgoing,
           (count(f.amount) FILTER (WHERE f.direction = 'CREDIT'))::int AS incoming_count,
           (count(f.amount) FILTER (WHERE f.direction = 'DEBIT'))::int AS outgoing_count,
           COALESCE(sum(f.amount) FILTER (WHERE f.direction = 'CREDIT' AND f."categoryId" IS NULL), 0)::text
             AS incoming_untagged,
           COALESCE(sum(f.amount) FILTER (WHERE f.direction = 'DEBIT' AND f."categoryId" IS NULL), 0)::text
             AS outgoing_untagged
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
      incomingUntagged: new Prisma.Decimal(r.incoming_untagged),
      outgoingUntagged: new Prisma.Decimal(r.outgoing_untagged),
    };
  });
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
    incomingUntagged: moneyToString(c.incomingUntagged),
    outgoingUntagged: moneyToString(c.outgoingUntagged),
  };
}
