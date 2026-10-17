import type { Prisma } from '../generated/prisma/client.js';

export interface CategorizeInput {
  merchantKey: string;
  merchant: string;
  vpa: string;
}

/**
 * Picks a category for newly imported transactions.
 * The only implementation today looks up the user's VendorRules. An LLM-backed
 * categorizer can implement the same interface without touching routes or the sync job.
 */
export interface Categorizer {
  /** Returns merchantKey -> categoryId for the inputs it can categorize. Unknown vendors are omitted. */
  categorize(
    userId: string,
    items: readonly CategorizeInput[],
    db: Prisma.TransactionClient,
  ): Promise<Map<string, string>>;
}
