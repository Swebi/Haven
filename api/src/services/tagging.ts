import type { CategoryDirection, Direction } from '../generated/prisma/client.js';
import { HttpError, notFound } from '../lib/errors.js';
import { prisma, Prisma } from '../lib/prisma.js';
import {
  serializeTransactionRow,
  type TransactionRow,
  type WireTransaction,
} from '../lib/serialize.js';
import { TRANSACTION_ROW_COLUMNS } from './transaction-list.js';

export interface TagResult {
  transaction: WireTransaction;
  updatedOthers: number;
  /**
   * The vendor's other payments that took the category (now taggedBy RULE), with what the
   * client needs to update its figures without refetching: amount, direction, day, account and
   * the category each had before.
   */
  others: RetaggedRow[];
}

export interface RetaggedRow {
  id: string;
  amount: string;
  direction: Direction;
  txnDate: string;
  accountId: string | null;
  previousCategoryId: string | null;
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

interface TargetRow extends TransactionRow {
  new_id: string | null;
  new_name: string | null;
  new_icon: string | null;
  new_directions: CategoryDirection | null;
  new_group_id: string | null;
  new_group_name: string | null;
  new_group_icon: string | null;
}

/**
 * Tag one transaction and remember the vendor.
 * - Upserts the VendorRule for the merchantKey.
 * - Sets this transaction to the category with taggedBy USER.
 * - With applyToVendor, retags every other payment from the vendor that the user has NOT tagged
 *   by hand (taggedBy RULE). Hand-tagged rows are never overwritten.
 * A null categoryId clears only this transaction and leaves the rule and other rows alone.
 * A note can be saved on its own.
 *
 * Two round trips: one read (the payment as the list shows it, plus the new category and its
 * group, all checked against the user), then ONE statement for every write. A single statement
 * is atomic on its own, so the rule and both updates land together or not at all.
 */
export async function tagTransaction(
  userId: string,
  transactionId: string,
  input: TagInput,
): Promise<TagResult> {
  const applyToVendor = input.applyToVendor ?? true;
  const wantedCategory = typeof input.categoryId === 'string' ? input.categoryId : null;

  const [target] = await prisma.$queryRaw<TargetRow[]>`
    SELECT ${TRANSACTION_ROW_COLUMNS},
           n.id AS new_id, n.name AS new_name, n.icon AS new_icon,
           n.directions::text AS new_directions,
           ng.id AS new_group_id, ng.name AS new_group_name, ng.icon AS new_group_icon
    FROM "Transaction" t
    LEFT JOIN "Category" c ON c.id = t."categoryId"
    LEFT JOIN "Category" g ON g.id = c."parentId"
    LEFT JOIN "Account" a ON a.id = t."accountId"
    LEFT JOIN "Category" n ON n.id = ${wantedCategory}::text
      AND n."archivedAt" IS NULL
      AND (n."userId" IS NULL OR n."userId" = ${userId})
    LEFT JOIN "Category" ng ON ng.id = n."parentId"
    WHERE t.id = ${transactionId} AND t."userId" = ${userId}`;
  if (!target) throw notFound('That transaction does not exist.');

  const note =
    input.note === undefined ? undefined : input.note === null ? null : input.note.trim() || null;
  const set: Prisma.Sql[] = [];
  if (note !== undefined) set.push(Prisma.sql`note = ${note}`);
  const wire = serializeTransactionRow(target);
  if (note !== undefined) wire.note = note;
  let others: RetaggedRow[] = [];

  if (input.categoryId === null) {
    set.push(Prisma.sql`"categoryId" = NULL, "taggedBy" = NULL`);
    wire.categoryId = null;
    wire.category = null;
    wire.taggedBy = null;
  } else if (input.categoryId !== undefined) {
    if (!target.new_id || !target.new_name || !target.new_icon || !target.new_directions) {
      throw notFound('That category does not exist. Pick another one.');
    }
    const directions = target.new_directions;
    if (!compatibleDirections(target.direction).includes(directions)) {
      throw new HttpError(
        400,
        `${target.new_name} is not for ${target.direction === 'DEBIT' ? 'payments out' : 'money in'}. Pick another category.`,
        'category_direction',
      );
    }
    const categoryId = target.new_id;
    set.push(Prisma.sql`"categoryId" = ${categoryId}, "taggedBy" = 'USER'`);
    // @updatedAt is client-side in Prisma (UTC); the column has no time zone.
    const now = new Date().toISOString();
    others = await prisma.$queryRaw<RetaggedRow[]>`
      WITH rule AS (
        INSERT INTO "VendorRule" ("userId", "merchantKey", "categoryId", "updatedAt")
        VALUES (${userId}, ${target.merchantKey}, ${categoryId}, ${now}::timestamp)
        ON CONFLICT ("userId", "merchantKey")
        DO UPDATE SET "categoryId" = EXCLUDED."categoryId", "updatedAt" = EXCLUDED."updatedAt"
      ),
      me AS (
        UPDATE "Transaction" SET ${Prisma.join(set)}
        WHERE id = ${target.id} AND "userId" = ${userId}
      )
      UPDATE "Transaction" t SET "categoryId" = ${categoryId}, "taggedBy" = 'RULE'
      FROM (
        SELECT id, "categoryId" AS previous
        FROM "Transaction"
        WHERE ${applyToVendor}
          AND "userId" = ${userId}
          AND "merchantKey" = ${target.merchantKey}
          AND id <> ${target.id}
          -- A DEBIT-only category never lands on this vendor's incoming payments, and vice versa.
          AND (${directions}::text = 'BOTH' OR direction::text = ${directions}::text)
          AND ("taggedBy" IS NULL OR "taggedBy" <> 'USER')
      ) o
      WHERE t.id = o.id
      RETURNING t.id, t.amount::text AS amount, t.direction::text AS direction,
                to_char(t."txnDate", 'YYYY-MM-DD') AS "txnDate", t."accountId",
                o.previous AS "previousCategoryId"`;
    wire.categoryId = categoryId;
    wire.category = {
      id: categoryId,
      name: target.new_name,
      icon: target.new_icon,
      group:
        target.new_group_id && target.new_group_name !== null && target.new_group_icon !== null
          ? { id: target.new_group_id, name: target.new_group_name, icon: target.new_group_icon }
          : null,
    };
    wire.taggedBy = 'USER';
    return { transaction: wire, updatedOthers: others.length, others };
  }

  if (set.length > 0) {
    await prisma.$executeRaw`
      UPDATE "Transaction" SET ${Prisma.join(set)}
      WHERE id = ${target.id} AND "userId" = ${userId}`;
  }
  return { transaction: wire, updatedOthers: 0, others };
}
