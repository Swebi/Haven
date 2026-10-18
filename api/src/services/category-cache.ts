import type { Category } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';

/**
 * The system categories, held in memory. They only change when `seedSystemCategories` runs (API
 * boot, `npm run seed`), which refreshes this, so requests merge the user's own categories into
 * it instead of reading the whole table each time. Archived rows are kept: payments tagged with
 * them still show and roll up.
 */
let cache: { rows: Category[]; byId: Map<string, Category> } | null = null;

export function setSystemCategories(rows: Category[]): void {
  cache = { rows, byId: new Map(rows.map((c) => [c.id, c])) };
}

async function load() {
  if (!cache) setSystemCategories(await prisma.category.findMany({ where: { userId: null } }));
  return cache as NonNullable<typeof cache>;
}

/** Every system category, archived ones included. */
export async function systemCategories(): Promise<Category[]> {
  return (await load()).rows;
}

/**
 * Categories by id for one user (system and the user's own, archived included), each with its
 * parent. One query at most: only ids that are not system categories go to the database.
 */
export async function categoriesById(
  userId: string,
  ids: string[],
): Promise<Map<string, Category & { parent: Category | null }>> {
  const { byId } = await load();
  const custom = ids.filter((id) => !byId.has(id));
  const own = custom.length
    ? await prisma.category.findMany({ where: { id: { in: custom }, userId } })
    : [];
  const ownById = new Map(own.map((c) => [c.id, c]));
  // A custom subcategory can sit under a system group or under another custom group.
  const missingParents = own
    .map((c) => c.parentId)
    .filter((p): p is string => p !== null && !byId.has(p) && !ownById.has(p));
  if (missingParents.length) {
    for (const c of await prisma.category.findMany({
      where: { id: { in: missingParents }, userId },
    })) {
      ownById.set(c.id, c);
    }
  }
  const find = (id: string) => byId.get(id) ?? ownById.get(id);
  const out = new Map<string, Category & { parent: Category | null }>();
  for (const id of ids) {
    const c = find(id);
    if (c) out.set(id, { ...c, parent: c.parentId ? (find(c.parentId) ?? null) : null });
  }
  return out;
}
