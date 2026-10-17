import type { Categorizer } from './types.js';

export const ruleCategorizer: Categorizer = {
  async categorize(userId, items, db) {
    const keys = [...new Set(items.map((i) => i.merchantKey))];
    if (keys.length === 0) return new Map();
    const rules = await db.vendorRule.findMany({
      where: { userId, merchantKey: { in: keys } },
      select: { merchantKey: true, categoryId: true },
    });
    return new Map(rules.map((r) => [r.merchantKey, r.categoryId]));
  },
};
