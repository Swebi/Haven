import { Router } from 'express';
import { z } from 'zod';
import { moneyToString } from '../lib/money.js';
import { monthParam, monthRange } from '../lib/month.js';
import { prisma, Prisma } from '../lib/prisma.js';
import { serializeTransaction } from '../lib/serialize.js';
import { currentUser } from '../middleware/auth.js';
import { tagTransaction } from '../services/tagging.js';

export const dataRouter = Router();

dataRouter.get('/months', async (req, res) => {
  const { id: userId } = currentUser(req);
  const rows = await prisma.$queryRaw<{ month: string; count: number; untagged: number }[]>`
    SELECT to_char("txnDate", 'YYYY-MM') AS month,
           count(*)::int AS count,
           (count(*) FILTER (WHERE "category" IS NULL))::int AS untagged
    FROM "Transaction"
    WHERE "userId" = ${userId}
    GROUP BY 1
    ORDER BY 1 DESC`;
  res.json({ months: rows });
});

const listQuery = z.object({
  month: monthParam,
  untagged: z.enum(['0', '1']).optional(),
});

dataRouter.get('/transactions', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { month, untagged } = listQuery.parse(req.query);
  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      txnDate: monthRange(month),
      ...(untagged === '1' ? { category: null } : {}),
    },
    orderBy: [{ txnDate: 'desc' }, { receivedAt: 'desc' }, { id: 'asc' }],
  });
  res.json({ transactions: transactions.map(serializeTransaction) });
});

dataRouter.get('/summary', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { month } = z.object({ month: monthParam }).parse(req.query);
  const groups = await prisma.transaction.groupBy({
    by: ['category'],
    where: { userId, direction: 'DEBIT', txnDate: monthRange(month) },
    _sum: { amount: true },
    _count: { _all: true },
  });

  const zero = new Prisma.Decimal(0);
  const categories = groups
    .map((g) => ({
      category: g.category,
      label: g.category ?? 'Untagged',
      amount: g._sum.amount ?? zero,
      count: g._count._all,
    }))
    .sort((a, b) => b.amount.comparedTo(a.amount));
  const total = categories.reduce((sum, c) => sum.plus(c.amount), zero);

  res.json({
    month,
    total: moneyToString(total),
    count: categories.reduce((n, c) => n + c.count, 0),
    categories: categories.map((c) => ({ ...c, amount: moneyToString(c.amount) })),
  });
});

dataRouter.get('/categories', async (req, res) => {
  const { id: userId } = currentUser(req);
  const groups = await prisma.transaction.groupBy({
    by: ['category'],
    where: { userId, category: { not: null } },
    _count: { _all: true },
    orderBy: { _count: { category: 'desc' } },
  });
  res.json({
    categories: groups.flatMap((g) => (g.category ? [g.category] : [])),
  });
});

const tagBody = z.object({
  category: z
    .string()
    .trim()
    .max(40, 'Keep category names under 40 characters.')
    .transform((s) => s.replace(/\s+/g, ' ')),
});

dataRouter.patch('/transactions/:id', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { id } = z.object({ id: z.string().min(1).max(64) }).parse(req.params);
  const { category } = tagBody.parse(req.body);
  const result = await tagTransaction(userId, id, category);
  res.json({
    transaction: serializeTransaction(result.transaction),
    updatedOthers: result.updatedOthers,
  });
});
