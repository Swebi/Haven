import { Router } from 'express';
import { z } from 'zod';
import { dayParam, rangeQuery } from '../lib/day.js';
import { accountIdParam } from '../lib/month.js';
import { prisma } from '../lib/prisma.js';
import { notFound } from '../lib/errors.js';
import { currentUser } from '../middleware/auth.js';
import { listDates } from '../services/ledger.js';
import {
  defaultDir,
  dirParam,
  listTransactions,
  MAX_PAGE_SIZE,
  sortParam,
} from '../services/transaction-list.js';
import { tagTransaction } from '../services/tagging.js';

export const dataRouter = Router();

const listQuery = z.object({
  untagged: z.enum(['0', '1']).optional(),
  accountId: accountIdParam,
  incoming: z.enum(['0', '1']).optional(),
  /** A group's id: payments tagged with the group or any of its subcategories. */
  group: z.string().min(1).max(64).optional(),
  day: dayParam.optional(),
  sort: sortParam,
  dir: dirParam,
  /** Rows per page; the list scrolls in 50s, the spreadsheet export asks for more. */
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
  /** From the previous page's `nextCursor`. */
  cursor: z.string().min(1).max(2000).optional(),
});

/**
 * One page (50 rows, or `limit`) of the list, sorted by `sort`/`dir` on the server. `nextCursor` is null on
 * the last page. The figures (hero, rows, heatmap, counts) come from their own endpoints, so the
 * page never has to load every payment of a long range.
 */
dataRouter.get('/transactions', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { from, to } = rangeQuery.parse(req.query);
  const q = listQuery.parse(req.query);
  const dates = listDates(from, to, q.day);
  const { transactions, nextCursor } = await listTransactions(
    {
      userId,
      start: dates.gte,
      end: dates.lt,
      untagged: q.untagged === '1',
      incoming: q.incoming === '1',
      accountId: q.accountId ?? null,
      groupId: q.group ?? null,
    },
    q.sort,
    q.dir ?? defaultDir(q.sort),
    q.cursor,
    q.limit,
  );
  res.json({ transactions, nextCursor });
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
  res.json(result);
});
