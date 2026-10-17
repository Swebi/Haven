import { flattenTaxonomy, systemCategoryId } from '../data/categories.js';
import { prisma } from '../lib/prisma.js';

export interface SeedSummary {
  created: number;
  updated: number;
  archived: number;
}

/**
 * Sync the system categories with `data/categories.ts`, by slug. Idempotent: rows that already
 * match are not touched. System categories are never deleted: one that left the file gets
 * `archivedAt`, and comes back if it returns.
 */
export async function seedSystemCategories(): Promise<SeedSummary> {
  const rows = flattenTaxonomy();
  const existing = await prisma.category.findMany({ where: { userId: null } });
  const bySlug = new Map(existing.map((c) => [c.slug, c]));
  const idFor = (slug: string) => bySlug.get(slug)?.id ?? systemCategoryId(slug);
  const summary: SeedSummary = { created: 0, updated: 0, archived: 0 };

  await prisma.$transaction(async (tx) => {
    // Parents come first in the flat list, so a child can always point at its parent's id.
    for (const row of rows) {
      const data = {
        parentId: row.parentSlug ? idFor(row.parentSlug) : null,
        name: row.name,
        description: row.description,
        icon: row.icon,
        keywords: row.keywords,
        kind: row.kind,
        directions: row.directions,
        sortOrder: row.sortOrder,
        isSystem: true,
        archivedAt: null,
      };
      const current = bySlug.get(row.slug);
      if (!current) {
        const created = await tx.category.create({
          data: { id: systemCategoryId(row.slug), slug: row.slug, userId: null, ...data },
        });
        bySlug.set(row.slug, created);
        summary.created += 1;
        continue;
      }
      const same =
        current.parentId === data.parentId &&
        current.name === data.name &&
        current.description === data.description &&
        current.icon === data.icon &&
        current.kind === data.kind &&
        current.directions === data.directions &&
        current.sortOrder === data.sortOrder &&
        current.isSystem &&
        current.archivedAt === null &&
        current.keywords.length === data.keywords.length &&
        current.keywords.every((k, i) => k === data.keywords[i]);
      if (!same) {
        await tx.category.update({ where: { id: current.id }, data });
        summary.updated += 1;
      }
    }

    const live = new Set(rows.map((r) => r.slug));
    const gone = existing.filter((c) => !live.has(c.slug) && c.archivedAt === null);
    if (gone.length > 0) {
      await tx.category.updateMany({
        where: { id: { in: gone.map((c) => c.id) } },
        data: { archivedAt: new Date() },
      });
      summary.archived = gone.length;
    }
  });

  return summary;
}
