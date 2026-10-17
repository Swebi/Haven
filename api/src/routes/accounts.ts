import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../lib/errors.js';
import { toDateOnly } from '../lib/month.js';
import { prisma } from '../lib/prisma.js';
import { serializeAccount } from '../lib/serialize.js';
import { currentUser } from '../middleware/auth.js';

export const accountsRouter = Router();

/** Bank accounts first, then credit cards, then debit cards. */
const KIND_ORDER = { ACCOUNT: 0, CREDIT_CARD: 1, DEBIT_CARD: 2 } as const;

/** Every account and card of this user (last 4 only), with how often and when it was used. */
accountsRouter.get('/', async (req, res) => {
  const { id: userId } = currentUser(req);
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
  res.json({ accounts: rows });
});

const nicknameBody = z.object({
  nickname: z
    .string()
    .trim()
    .max(24, 'Keep nicknames to 24 characters.')
    .transform((s) => s.replace(/\s+/g, ' '))
    // The "last 4 only" rule covers nicknames too: no card or account numbers.
    .refine(
      (s) => !/\d(?:[ -]?\d){4,}/.test(s),
      'Nicknames cannot hold more than 4 digits in a row. Use a name like "salary" instead.',
    )
    .nullable(),
});

accountsRouter.patch('/:id', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { id } = z.object({ id: z.string().min(1).max(64) }).parse(req.params);
  const { nickname } = nicknameBody.parse(req.body);
  const account = await prisma.account.findFirst({ where: { id, userId }, select: { id: true } });
  if (!account) throw notFound('That account does not exist.');
  const updated = await prisma.account.update({
    where: { id: account.id },
    data: { nickname: nickname || null },
  });
  res.json({ account: serializeAccount(updated) });
});
