import { flattenTaxonomy, systemCategoryId } from '../data/categories.js';
import type { Category } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { setSystemCategories } from './category-cache.js';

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

  // Work out every change first. Most boots change nothing, and then there is no transaction
  // and no write at all: one read of the system rows, which also fills the in-memory cache.
  const creates: Category[] = [];
  const updates: { id: string; data: Omit<Category, 'id' | 'slug' | 'userId' | 'createdAt'> }[] =
    [];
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
      // Parents come first in the flat list, so a child can always point at its parent's id.
      const created = {
        id: systemCategoryId(row.slug),
        slug: row.slug,
        userId: null,
        createdAt: new Date(),
        ...data,
      };
      bySlug.set(row.slug, created);
      creates.push(created);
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
    if (!same) updates.push({ id: current.id, data });
  }
  const live = new Set(rows.map((r) => r.slug));
  const gone = existing.filter((c) => !live.has(c.slug) && c.archivedAt === null);

  if (creates.length === 0 && updates.length === 0 && gone.length === 0) {
    setSystemCategories(existing);
    return summary;
  }

  await prisma.$transaction(async (tx) => {
    // Parents before children, in file order, so the parent FK always resolves.
    for (const c of creates) {
      await tx.category.create({ data: { ...c, createdAt: undefined } });
    }
    for (const u of updates) await tx.category.update({ where: { id: u.id }, data: u.data });
    if (gone.length > 0) {
      await tx.category.updateMany({
        where: { id: { in: gone.map((c) => c.id) } },
        data: { archivedAt: new Date() },
      });
    }
  });
  summary.created = creates.length;
  summary.updated = updates.length;
  summary.archived = gone.length;
  setSystemCategories(await prisma.category.findMany({ where: { userId: null } }));
  return summary;
}
