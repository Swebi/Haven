import type { Prisma } from '../generated/prisma/client.js';
import { moneyToString } from './money.js';
import { toDateOnly } from './month.js';

/** Load a transaction with its category and that category's group, so rows can show both. */
export const transactionInclude = {
  category: { include: { parent: true } },
} satisfies Prisma.TransactionInclude;

export type TransactionWithCategory = Prisma.TransactionGetPayload<{
  include: typeof transactionInclude;
}>;

export function serializeTransaction(t: TransactionWithCategory) {
  const c = t.category;
  return {
    id: t.id,
    direction: t.direction,
    amount: moneyToString(t.amount),
    accountLast4: t.accountLast4,
    vpa: t.vpa,
    upiRef: t.upiRef,
    merchant: t.merchant,
    merchantKey: t.merchantKey,
    txnDate: toDateOnly(t.txnDate),
    receivedAt: t.receivedAt.toISOString(),
    note: t.note,
    categoryId: t.categoryId,
    category: c
      ? {
          id: c.id,
          name: c.name,
          icon: c.icon,
          group: c.parent ? { id: c.parent.id, name: c.parent.name, icon: c.parent.icon } : null,
        }
      : null,
    taggedBy: t.taggedBy,
  };
}
