import { Router } from 'express';
import { z } from 'zod';
import { moneyToString } from '../lib/money.js';
import { accountIdParam, monthParam, monthRange } from '../lib/month.js';
import { prisma, Prisma } from '../lib/prisma.js';
import { serializeTransaction, transactionInclude } from '../lib/serialize.js';
import { notFound } from '../lib/errors.js';
import { currentUser } from '../middleware/auth.js';
import { cashflowForMonth } from '../services/cashflow.js';
import { tagTransaction } from '../services/tagging.js';

export const dataRouter = Router();

dataRouter.get('/months', async (req, res) => {
  const { id: userId } = currentUser(req);
  const accountId = accountIdParam.parse(req.query.accountId) ?? null;
  const rows = await prisma.$queryRaw<{ month: string; count: number; untagged: number; incoming: number }[]>`
    SELECT to_char("txnDate", 'YYYY-MM') AS month,
           count(*)::int AS count,
           (count(*) FILTER (WHERE "categoryId" IS NULL))::int AS untagged,
           (count(*) FILTER (WHERE "direction" = 'CREDIT'))::int AS incoming
    FROM "Transaction"
    WHERE "userId" = ${userId}
      AND (${accountId}::text IS NULL OR "accountId" = ${accountId}::text)
    GROUP BY 1
    ORDER BY 1 DESC`;
  res.json({ months: rows });
});

const listQuery = z.object({
  month: monthParam,
  untagged: z.enum(['0', '1']).optional(),
  accountId: accountIdParam,
  incoming: z.enum(['0', '1']).optional(),
  /** A group's id: payments tagged with the group or any of its subcategories. */
  group: z.string().min(1).max(64).optional(),
});

dataRouter.get('/transactions', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { month, untagged, incoming, accountId, group } = listQuery.parse(req.query);
  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      txnDate: monthRange(month),
      ...(untagged === '1' ? { categoryId: null } : {}),
      ...(incoming === '1' ? { direction: 'CREDIT' as const } : {}),
      ...(accountId ? { accountId } : {}),
      ...(group ? { category: { OR: [{ id: group }, { parentId: group }] } } : {}),
    },
    include: transactionInclude,
    orderBy: [{ txnDate: 'desc' }, { receivedAt: 'desc' }, { id: 'asc' }],
  });
  res.json({ transactions: transactions.map(serializeTransaction) });
});

/** One row of the summary: a group, with its subcategories broken out. */
interface Bucket {
  categoryId: string;
  name: string;
  icon: string;
  total: Prisma.Decimal;
}

dataRouter.get('/summary', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { month, accountId } = z
    .object({ month: monthParam, accountId: accountIdParam })
    .parse(req.query);
  const zero = new Prisma.Decimal(0);

  // "Spent" is the overview's "out" for the same month, from the same function.
  const [flow, sums] = await Promise.all([
    cashflowForMonth(userId, month, accountId),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        direction: 'DEBIT',
        txnDate: monthRange(month),
        ...(accountId ? { accountId } : {}),
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  // Archived categories still roll up: a payment keeps its category when one is retired.
  const ids = sums.flatMap((r) => (r.categoryId ? [r.categoryId] : []));
  const cats = await prisma.category.findMany({
    where: { id: { in: ids } },
    include: { parent: true },
  });
  const catById = new Map(cats.map((c) => [c.id, c]));

  interface Group {
    categoryId: string;
    name: string;
    icon: string;
    kind: string;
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
      kind: root.kind,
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

  const all = [...groups.values()].sort(byTotalDesc);
  const spend = all.filter((g) => g.kind === 'EXPENSE');
  const movement = all.filter((g) => g.kind === 'MOVEMENT');
  const sumOf = (list: Group[]) => list.reduce((acc, g) => acc.plus(g.total), zero);

  res.json({
    month,
    // Spent = every non-MOVEMENT debit, untagged included, so the total is the full amount
    // even before tagging. Movement is reported next to it, never inside it.
    total: moneyToString(flow.outgoing),
    spend: spend.map(wire),
    movement: movement.map(wire),
    movedTotal: moneyToString(sumOf(movement)),
    // The count only decides whether the Untagged row shows; the page never prints it.
    untagged: { total: moneyToString(untaggedTotal), count: untaggedCount },
  });
});

/** How many of this vendor's other payments a vendor-wide tag would change. */
dataRouter.get('/transactions/:id/related', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { id } = z.object({ id: z.string().min(1).max(64) }).parse(req.params);
  const target = await prisma.transaction.findFirst({
    where: { id, userId },
    select: { id: true, merchantKey: true },
  });
  if (!target) throw notFound('That transaction does not exist.');
  const count = await prisma.transaction.count({
    where: {
      userId,
      merchantKey: target.merchantKey,
      id: { not: target.id },
      OR: [{ taggedBy: null }, { taggedBy: { not: 'USER' } }],
    },
  });
  res.json({ count });
});

const tagBody = z
  .object({
    categoryId: z.string().min(1).max(64).nullable().optional(),
    note: z.string().max(280, 'Keep notes under 280 characters.').nullable().optional(),
    applyToVendor: z.boolean().optional(),
  })
  .refine((b) => b.categoryId !== undefined || b.note !== undefined, 'Send a category or a note.');

dataRouter.patch('/transactions/:id', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { id } = z.object({ id: z.string().min(1).max(64) }).parse(req.params);
  const body = tagBody.parse(req.body);
  const result = await tagTransaction(userId, id, body);
  res.json({
    transaction: serializeTransaction(result.transaction),
    updatedOthers: result.updatedOthers,
  });
});
