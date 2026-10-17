import type { CategoryNode, CategoryRef, Transaction } from './types';

/** A category with its group resolved, flattened for search and lookup. */
export interface FlatCategory {
  node: CategoryNode;
  group: CategoryNode | null;
  /** "Food & Drinks › Tea & Coffee", or just the name for a group. */
  path: string;
}

export interface Catalog {
  tree: CategoryNode[];
  recent: string[];
  flat: FlatCategory[];
  byId: Map<string, FlatCategory>;
}

export const EMPTY_CATALOG: Catalog = { tree: [], recent: [], flat: [], byId: new Map() };

export function buildCatalog(tree: CategoryNode[], recent: string[]): Catalog {
  const flat: FlatCategory[] = [];
  for (const root of tree) {
    flat.push({ node: root, group: null, path: root.name });
    for (const child of root.children) {
      flat.push({ node: child, group: root, path: `${root.name} › ${child.name}` });
    }
  }
  return { tree, recent, flat, byId: new Map(flat.map((f) => [f.node.id, f])) };
}

/** Categories a payment in this direction may use. Debits never see Income. */
export function fitsDirection(node: CategoryNode, direction: Transaction['direction']): boolean {
  return node.directions === 'BOTH' || node.directions === direction;
}

export function forDirection(catalog: Catalog, direction: Transaction['direction']): Catalog {
  const tree = catalog.tree
    .filter((g) => fitsDirection(g, direction))
    .map((g) => ({ ...g, children: g.children.filter((c) => fitsDirection(c, direction)) }));
  return buildCatalog(
    tree,
    catalog.recent.filter((id) => {
      const f = catalog.byId.get(id);
      return f !== undefined && fitsDirection(f.node, direction);
    }),
  );
}

export function toRef(flat: FlatCategory): CategoryRef {
  return {
    id: flat.node.id,
    name: flat.node.name,
    icon: flat.node.icon,
    group: flat.group ? { id: flat.group.id, name: flat.group.name, icon: flat.group.icon } : null,
  };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function isSubsequence(q: string, text: string): boolean {
  let i = 0;
  for (const ch of text) if (ch === q[i] && ++i === q.length) return true;
  return false;
}

/** How well one text matches the query: 0 for no match. */
function textScore(q: string, text: string): number {
  if (text === q) return 100;
  if (text.startsWith(q)) return 80;
  if (text.split(' ').some((w) => w.startsWith(q))) return 70;
  if (text.includes(q)) return 55;
  return 0;
}

/**
 * Fuzzy search over names, group names and keywords. Name matches beat keyword matches beat
 * group-name matches (which surface a group's subcategories). A last-resort letters-in-order
 * match catches typos like "grcories". Best first; ties go to the more used category.
 */
export function searchCategories(flat: readonly FlatCategory[], query: string): FlatCategory[] {
  const q = norm(query);
  if (!q) return [];
  const scored: { f: FlatCategory; score: number }[] = [];
  for (const f of flat) {
    const name = norm(f.node.name);
    let score = textScore(q, name);
    for (const k of f.node.keywords) {
      const ks = textScore(q, norm(k));
      if (ks) score = Math.max(score, ks >= 70 ? 50 : 40);
    }
    if (f.group) {
      const gs = textScore(q, norm(f.group.name));
      if (gs) score = Math.max(score, gs >= 70 ? 30 : 20);
    }
    const compact = q.replace(/ /g, '');
    if (
      !score &&
      compact.length >= 4 &&
      name.startsWith(compact[0] ?? '') &&
      isSubsequence(compact, name.replace(/ /g, ''))
    ) {
      score = 15;
    }
    if (score) {
      // On a tie the more specific subcategory wins: "medic" should reach Medicines, not Medical.
      scored.push({ f, score: score + (f.group ? 0.5 : 0) });
    }
  }
  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.f.node.usageCount - a.f.node.usageCount ||
        a.f.path.localeCompare(b.f.path),
    )
    .map((s) => s.f);
}

/** True when the query is exactly the name of a visible category (so "create" is not offered). */
export function hasExactName(flat: readonly FlatCategory[], query: string): boolean {
  const q = norm(query);
  return q !== '' && flat.some((f) => norm(f.node.name) === q);
}
