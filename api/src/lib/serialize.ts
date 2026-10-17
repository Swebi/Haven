import type { Account, Prisma } from '../generated/prisma/client.js';
import { moneyToString } from './money.js';
import { toDateOnly } from './month.js';

/** Load a transaction with its category (and group) and the account or card it came from. */
export const transactionInclude = {
  category: { include: { parent: true } },
  account: true,
} satisfies Prisma.TransactionInclude;

export type TransactionWithCategory = Prisma.TransactionGetPayload<{
  include: typeof transactionInclude;
}>;

/** An account or card on the wire: last 4 only, never more. */
export function serializeAccount(a: Account) {
  return { id: a.id, bank: a.bank, kind: a.kind, last4: a.last4, nickname: a.nickname };
}

export function serializeTransaction(t: TransactionWithCategory) {
  const c = t.category;
  return {
    id: t.id,
    direction: t.direction,
    amount: moneyToString(t.amount),
    accountId: t.accountId,
    account: t.account ? serializeAccount(t.account) : null,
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
