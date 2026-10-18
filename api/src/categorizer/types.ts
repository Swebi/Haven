import type { Direction, Prisma } from '../generated/prisma/client.js';

export interface CategorizeInput {
  merchantKey: string;
  merchant: string;
  vpa: string;
  direction: Direction;
}

/**
 * Picks a category for newly imported transactions.
 * ruleCategorizer (the user's VendorRules) runs at import. llmCategorizer runs later, in the
 * ai-tagging queue, for vendors no rule covers.
 */
export interface Categorizer {
  /** Returns merchantKey -> categoryId for the inputs it can categorize. Unknown vendors are omitted. */
  categorize(
    userId: string,
    items: readonly CategorizeInput[],
    db: Prisma.TransactionClient,
  ): Promise<Map<string, string>>;
}
