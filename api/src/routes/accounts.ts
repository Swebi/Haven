import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { serializeAccount } from '../lib/serialize.js';
import { currentUser } from '../middleware/auth.js';
import { accountsFor } from '../services/ledger.js';

export const accountsRouter = Router();

/** Every account and card of this user (last 4 only), with how often and when it was used. */
accountsRouter.get('/', async (req, res) => {
  const { id: userId } = currentUser(req);
  res.json(await accountsFor(userId));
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
