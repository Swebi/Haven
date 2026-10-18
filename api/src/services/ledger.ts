import type { Category } from '../generated/prisma/client.js';
import { addDays, dayRange } from '../lib/day.js';
import { moneyToString } from '../lib/money.js';
import { currentMonth, shiftMonth, toDateOnly } from '../lib/month.js';
import { prisma, Prisma } from '../lib/prisma.js';
import { serializeAccount } from '../lib/serialize.js';
import {
  cashflowByMonth,
  cashflowForMonth,
  cashflowToWire,
  spentByDay,
  spentForRange,
} from './cashflow.js';
import { categoriesById, systemCategories } from './category-cache.js';

/**
 * The ledger's read models, one function per figure. The single-purpose routes and
 * `GET /api/dashboard` both call these, so each figure has exactly one implementation.
 * Every function is scoped by `userId` and returns the wire shape.
 */

/** Months with payments (newest first) and the first payment's day ("all time" starts there). */
export async function monthsFor(userId: string, accountId: string | null) {
  const rows = await prisma.$queryRaw<
    { month: string; count: number; untagged: number; first: string }[]
  >`
    SELECT to_char("txnDate", 'YYYY-MM') AS month,
           count(*)::int AS count,
           (count(*) FILTER (WHERE "categoryId" IS NULL))::int AS untagged,
           to_char(min("txnDate"), 'YYYY-MM-DD') AS first
    FROM "Transaction"
    WHERE "userId" = ${userId}
      AND (${accountId}::text IS NULL OR "accountId" = ${accountId}::text)
    GROUP BY 1
    ORDER BY 1 DESC`;
  return {
    months: rows.map(({ month, count, untagged }) => ({ month, count, untagged })),
    firstDate: rows.at(-1)?.first ?? null,
  };
}

export async function googleStatusFor(userId: string) {
  const account = await prisma.googleAccount.findUnique({
    where: { userId },
    select: { googleEmail: true, status: true, lastSyncAt: true },
  });
  return {
    connected: Boolean(account),
    googleEmail: account?.googleEmail ?? null,
    status: account?.status ?? null,
    lastSyncAt: account?.lastSyncAt?.toISOString() ?? null,
  };
}

export interface CategoryNode {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  description: string;
  icon: string;
  keywords: string[];
  kind: Category['kind'];
  directions: Category['directions'];
  isSystem: boolean;
  /** Payments of this user tagged directly with this category. */
  usageCount: number;
  children: CategoryNode[];
}

export function categoryNode(c: Category, usage: Map<string, number>): CategoryNode {
  return {
    id: c.id,
    parentId: c.parentId,
    slug: c.slug,
    name: c.name,
    description: c.description,
    icon: c.icon,
    keywords: c.keywords,
    kind: c.kind,
    directions: c.directions,
    isSystem: c.isSystem,
    usageCount: usage.get(c.id) ?? 0,
    children: [],
  };
}

const RECENT_LIMIT = 6;

/**
 * The tree: system categories (from memory) plus this user's own, with how often each is used.
 * Display order is `sortOrder`, then name, as the database used to sort it.
 */
export async function categoryTreeFor(userId: string, direction?: 'DEBIT' | 'CREDIT') {
  const [system, own, usageRows, ruleRows] = await Promise.all([
    systemCategories(),
    prisma.category.findMany({ where: { userId, archivedAt: null } }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { userId, categoryId: { not: null } },
      _count: { _all: true },
    }),
    // A vendor rule is rewritten every time its vendor is tagged, so updatedAt orders "recent".
    prisma.vendorRule.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: { categoryId: true },
      take: 60,
    }),
  ]);
  const fits = (c: Category) =>
    c.archivedAt === null && (!direction || c.directions === direction || c.directions === 'BOTH');
  const rows = [...system, ...own]
    .filter(fits)
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const usage = new Map<string, number>();
  for (const u of usageRows) if (u.categoryId) usage.set(u.categoryId, u._count._all);

  const nodes = new Map(rows.map((c) => [c.id, categoryNode(c, usage)]));
  const roots: CategoryNode[] = [];
  for (const n of nodes.values()) {
    if (n.parentId === null) roots.push(n);
    else nodes.get(n.parentId)?.children.push(n); // a child whose group is hidden is hidden too
  }

  const recent: string[] = [];
  for (const r of ruleRows) {
    if (nodes.has(r.categoryId) && !recent.includes(r.categoryId)) recent.push(r.categoryId);
    if (recent.length === RECENT_LIMIT) break;
  }
  return { categories: roots, recent };
}

/** Bank accounts first, then credit cards, then debit cards. */
const KIND_ORDER = { ACCOUNT: 0, CREDIT_CARD: 1, DEBIT_CARD: 2 } as const;

/** Every account and card of this user (last 4 only), with how often and when it was used. */
export async function accountsFor(userId: string) {
  const [accounts, usage] = await Promise.all([
    prisma.account.findMany({ where: { userId } }),
    prisma.transaction.groupBy({
      by: ['accountId'],
      where: { userId, accountId: { not: null } },
      _count: { _all: true },
      _min: { txnDate: true },
      _max: { txnDate: true },
    }),
  ]);
  const usageById = new Map(usage.map((u) => [u.accountId, u]));
  const rows = accounts.map((a) => {
    const u = usageById.get(a.id);
    return {
      ...serializeAccount(a),
      paymentCount: u?._count._all ?? 0,
      firstPaymentDate: u?._min.txnDate ? toDateOnly(u._min.txnDate) : null,
      lastPaymentDate: u?._max.txnDate ? toDateOnly(u._max.txnDate) : null,
    };
  });
  rows.sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (b.lastPaymentDate ?? '').localeCompare(a.lastPaymentDate ?? '') ||
      a.last4.localeCompare(b.last4),
  );
  return { accounts: rows };
}

/** The chart always shows this many months, ending at the current calendar month. */
const WINDOW_MONTHS = 6;

/**
 * `window`: the current month and the 5 before it, oldest first, zero-filled. It never moves
 * with the selection. `selected`: the same row for `month`, looked up separately only when it
 * falls outside the window.
 */
export async function overviewFor(userId: string, month: string, accountId: string | null) {
  const last = currentMonth();
  const first = shiftMonth(last, -(WINDOW_MONTHS - 1));
  const window = await cashflowByMonth(userId, first, last, accountId);
  const selected =
    window.find((w) => w.month === month) ?? (await cashflowForMonth(userId, month, accountId));
  return { window: window.map(cashflowToWire), selected: cashflowToWire(selected) };
}

/**
 * The list's dates: the range, or the heatmap's ?day= inside it. A day outside the range
 * matches nothing (an empty [day, day) window).
 */
export function listDates(from: string, to: string, day: string | undefined | null) {
  if (day === undefined || day === null) return dayRange(from, to);
  return day >= from && day <= to ? dayRange(day, day) : dayRange(day, addDays(day, -1));
}

/**
 * The transactions header counts ("N payments", "only untagged (N)", "only incoming (N)"):
 * every payment in the range (and day, when one is picked), both directions, MOVEMENT
 * included, and the untagged and the incoming parts of that same set.
 */
export async function countsFor(
  userId: string,
  from: string,
  to: string,
  day: string | null,
  accountId: string | null,
) {
  const { gte, lt } = listDates(from, to, day);
  // One pass over the range (the userId + txnDate index) for all three counts.
  const [row] = await prisma.$queryRaw<{ count: number; untagged: number; incoming: number }[]>`
    SELECT count(*)::int AS count,
           (count(*) FILTER (WHERE "categoryId" IS NULL))::int AS untagged,
           (count(*) FILTER (WHERE direction = 'CREDIT'))::int AS incoming
    FROM "Transaction"
    WHERE "userId" = ${userId}
      AND "txnDate" >= ${gte}::date
      AND "txnDate" < ${lt}::date
      AND (${accountId}::text IS NULL OR "accountId" = ${accountId}::text)`;
  const { count = 0, untagged = 0, incoming = 0 } = row ?? {};
  return { count, untagged, incoming };
}

/** The heatmap: "spent" and payments per IST day of the range (sparse; the client fills empty days). */
export async function daysFor(userId: string, from: string, to: string, accountId: string | null) {
  const days = await spentByDay(userId, from, to, accountId);
  return {
    from,
    to,
    days: days.map((d) => ({
      date: d.date,
      spent: moneyToString(d.spent),
      hasUntagged: d.hasUntagged,
      count: d.count,
    })),
  };
}

/** One row of the summary: a group, with its subcategories broken out. */
interface Bucket {
  categoryId: string;
  name: string;
  icon: string;
  total: Prisma.Decimal;
}

export async function summaryFor(
  userId: string,
  from: string,
  to: string,
  accountId: string | null,
) {
  const zero = new Prisma.Decimal(0);

  // "Spent" comes from the cash-flow service, the same rows as the overview's "out" and the
  // heatmap's days.
  const [spent, sums] = await Promise.all([
    spentForRange(userId, from, to, accountId),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        direction: 'DEBIT',
        txnDate: dayRange(from, to),
        ...(accountId ? { accountId } : {}),
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  // Archived categories still roll up: a payment keeps its category when one is retired.
  const ids = sums.flatMap((r) => (r.categoryId ? [r.categoryId] : []));
  const catById = await categoriesById(userId, ids);

  interface Group {
    categoryId: string;
    name: string;
    icon: string;
    total: Prisma.Decimal;
    children: Bucket[];
  }
  const groups = new Map<string, Group>();
  let untaggedTotal = zero;
  let untaggedCount = 0;

  for (const row of sums) {
    const amount = row._sum.amount ?? zero;
    const cat = row.categoryId ? catById.get(row.categoryId) : undefined;
    if (!cat) {
      untaggedTotal = untaggedTotal.plus(amount);
      untaggedCount += row._count._all;
      continue;
    }
    const root = cat.parent ?? cat;
    const g = groups.get(root.id) ?? {
      categoryId: root.id,
      name: root.name,
      icon: root.icon,
      total: zero,
      children: [],
    };
    g.total = g.total.plus(amount);
    g.children.push({
      categoryId: cat.id,
      name: cat.name,
      icon: cat.icon,
      total: amount,
    });
    groups.set(root.id, g);
  }

  const byTotalDesc = <T extends { total: Prisma.Decimal }>(a: T, b: T) =>
    b.total.comparedTo(a.total);
  const wire = (g: Group) => ({
    categoryId: g.categoryId,
    name: g.name,
    icon: g.icon,
    total: moneyToString(g.total),
    children: g.children.sort(byTotalDesc).map((c) => ({ ...c, total: moneyToString(c.total) })),
  });

  // Every debit group is spending, MOVEMENT (savings, investments, transfers) included.
  const spend = [...groups.values()].sort(byTotalDesc);

  return {
    from,
    to,
    // Spent = every debit, untagged included, so the total is the full amount even before
    // tagging, and the rows below add up to it.
    total: moneyToString(spent),
    spend: spend.map(wire),
    // The count only decides whether the Untagged row shows; the page never prints it.
    untagged: { total: moneyToString(untaggedTotal), count: untaggedCount },
  };
}
