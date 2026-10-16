import type { Transaction } from '../generated/prisma/client.js';
import { moneyToString } from './money.js';
import { toDateOnly } from './month.js';

export function serializeTransaction(t: Transaction) {
  return {
    id: t.id,
    direction: t.direction,
    amount: moneyToString(t.amount),
    accountLast4: t.accountLast4,
    vpa: t.vpa,
    merchant: t.merchant,
    merchantKey: t.merchantKey,
    txnDate: toDateOnly(t.txnDate),
    receivedAt: t.receivedAt.toISOString(),
    category: t.category,
    taggedBy: t.taggedBy,
  };
}
