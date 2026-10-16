import { notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import type { Transaction } from '../generated/prisma/client.js';

export interface TagResult {
  transaction: Transaction;
  updatedOthers: number;
}

/**
 * Tag one transaction and remember the vendor.
 * - Upserts the VendorRule for the merchantKey.
 * - Sets this transaction to the category with taggedBy USER.
 * - Retags every other transaction from the same vendor that the user has NOT tagged by hand.
 * An empty category clears only this transaction and leaves the rule and other rows alone.
 */
export async function tagTransaction(
  userId: string,
  transactionId: string,
  category: string,
): Promise<TagResult> {
  return prisma.$transaction(async (tx) => {
    const target = await tx.transaction.findFirst({
      where: { id: transactionId, userId },
      select: { id: true, merchantKey: true },
    });
    if (!target) throw notFound('That transaction does not exist.');

    if (category === '') {
      const transaction = await tx.transaction.update({
        where: { id: target.id },
        data: { category: null, taggedBy: null },
      });
      return { transaction, updatedOthers: 0 };
    }

    await tx.vendorRule.upsert({
      where: { userId_merchantKey: { userId, merchantKey: target.merchantKey } },
      create: { userId, merchantKey: target.merchantKey, category },
      update: { category },
    });

    const transaction = await tx.transaction.update({
      where: { id: target.id },
      data: { category, taggedBy: 'USER' },
    });

    const others = await tx.transaction.updateMany({
      where: {
        userId,
        merchantKey: target.merchantKey,
        id: { not: target.id },
        OR: [{ taggedBy: null }, { taggedBy: { not: 'USER' } }],
      },
      data: { category, taggedBy: 'RULE' },
    });

    return { transaction, updatedOthers: others.count };
  });
}
