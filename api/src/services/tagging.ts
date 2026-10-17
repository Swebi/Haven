import type { CategoryDirection, Direction } from '../generated/prisma/client.js';
import { HttpError, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { transactionInclude, type TransactionWithCategory } from '../lib/serialize.js';

export interface TagResult {
  transaction: TransactionWithCategory;
  updatedOthers: number;
}

export interface TagInput {
  /** undefined: leave the category alone. null: clear this payment's category. */
  categoryId?: string | null;
  /** undefined: leave the note alone. null or empty: remove it. */
  note?: string | null;
  /** Retag the vendor's other payments that were not tagged by hand. Defaults to true. */
  applyToVendor?: boolean;
}

/** Category directions a payment in this direction may use. */
export function compatibleDirections(direction: Direction): CategoryDirection[] {
  return [direction, 'BOTH'];
}

/**
 * Tag one transaction and remember the vendor, in one DB transaction.
 * - Upserts the VendorRule for the merchantKey.
 * - Sets this transaction to the category with taggedBy USER.
 * - With applyToVendor, retags every other payment from the vendor that the user has NOT tagged
 *   by hand (taggedBy RULE). Hand-tagged rows are never overwritten.
 * A null categoryId clears only this transaction and leaves the rule and other rows alone.
 * A note can be saved on its own.
 */
export async function tagTransaction(
  userId: string,
  transactionId: string,
  input: TagInput,
): Promise<TagResult> {
  const applyToVendor = input.applyToVendor ?? true;

  return prisma.$transaction(async (tx) => {
    const target = await tx.transaction.findFirst({
      where: { id: transactionId, userId },
      select: { id: true, merchantKey: true, direction: true },
    });
    if (!target) throw notFound('That transaction does not exist.');

    const note =
      input.note === undefined ? undefined : input.note === null ? null : input.note.trim() || null;
    const data: { categoryId?: string | null; taggedBy?: 'USER' | null; note?: string | null } = {};
    if (note !== undefined) data.note = note;
    let updatedOthers = 0;

    if (input.categoryId === null) {
      data.categoryId = null;
      data.taggedBy = null;
    } else if (input.categoryId !== undefined) {
      const category = await tx.category.findFirst({
        where: {
          id: input.categoryId,
          archivedAt: null,
          OR: [{ userId: null }, { userId }],
        },
        select: { id: true, name: true, directions: true },
      });
      if (!category) throw notFound('That category does not exist. Pick another one.');
      if (!compatibleDirections(target.direction).includes(category.directions)) {
        throw new HttpError(
          400,
          `${category.name} is not for ${target.direction === 'DEBIT' ? 'payments out' : 'money in'}. Pick another category.`,
          'category_direction',
        );
      }

      await tx.vendorRule.upsert({
        where: { userId_merchantKey: { userId, merchantKey: target.merchantKey } },
        create: { userId, merchantKey: target.merchantKey, categoryId: category.id },
        update: { categoryId: category.id },
      });
      data.categoryId = category.id;
      data.taggedBy = 'USER';

      if (applyToVendor) {
        const others = await tx.transaction.updateMany({
          where: {
            userId,
            merchantKey: target.merchantKey,
            id: { not: target.id },
            // A DEBIT-only category never lands on this vendor's incoming payments, and vice versa.
            ...(category.directions === 'BOTH' ? {} : { direction: category.directions }),
            OR: [{ taggedBy: null }, { taggedBy: { not: 'USER' } }],
          },
          data: { categoryId: category.id, taggedBy: 'RULE' },
        });
        updatedOthers = others.count;
      }
    }

    const transaction = await tx.transaction.update({
      where: { id: target.id },
      data,
      include: transactionInclude,
    });
    return { transaction, updatedOthers };
  });
}
