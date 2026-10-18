// Local, exact updates of the ledger's figures after a tag, so the summary, the header counts
// and the overview move the moment a payment is tagged instead of after a refetch. Money stays
// exact: amounts are two-decimal strings, summed as integer paise (BigInt), never floats. The
// rules mirror the API's (api/src/services/ledger.ts and cashflow.ts); a refresh from the API
// follows a moment later and settles anything these cannot know.

import type { CategoryKind, CategoryRef, Counts, Overview, Summary, SummaryGroup } from './types';
import type { DayRange } from './day';

const toPaise = (amount: string): bigint => {
  const negative = amount.startsWith('-');
  const [int = '0', frac = ''] = amount.replace(/^-/, '').split('.');
  const p = BigInt(int || '0') * 100n + BigInt((frac + '00').slice(0, 2));
  return negative ? -p : p;
};

const fromPaise = (p: bigint): string => {
  const negative = p < 0n;
  const abs = negative ? -p : p;
  const frac = String(abs % 100n).padStart(2, '0');
  return `${negative ? '-' : ''}${String(abs / 100n)}.${frac}`;
};

/** One payment changing category. `from` is the category id it had; `to` the one it gets. */
export interface CategoryChange {
  amount: string;
  direction: 'DEBIT' | 'CREDIT';
  txnDate: string;
  accountId: string | null;
  from: string | null;
  to: CategoryRef | null;
}

/** The same change undone (for a rollback). `toRef` resolves the old category's ref. */
export function invert(c: CategoryChange, fromRef: CategoryRef | null): CategoryChange {
  return { ...c, from: c.to?.id ?? null, to: fromRef };
}

const inScope = (c: CategoryChange, r: DayRange, accountId: string | null) =>
  c.txnDate >= r.from && c.txnDate <= r.to && (accountId === null || c.accountId === accountId);

const byTotalDesc = <T extends { total: string }>(a: T, b: T) => {
  const d = toPaise(b.total) - toPaise(a.total);
  return d > 0n ? 1 : d < 0n ? -1 : 0;
};

/**
 * The summary after the changes (debits in its range and account only). Same grouping as the
 * API: a payment rolls up to its group; one tagged at group level is its group's own child row;
 * untagged and unknown categories go to the Untagged row. Null when nothing in it changes.
 */
export function applyToSummary(
  summary: Summary,
  accountId: string | null,
  changes: CategoryChange[],
): Summary | null {
  const range = { from: summary.from, to: summary.to };
  const relevant = changes.filter((c) => c.direction === 'DEBIT' && inScope(c, range, accountId));
  if (relevant.length === 0) return null;

  const groups = summary.spend.map((g) => ({ ...g, children: g.children.map((c) => ({ ...c })) }));
  let untaggedTotal = toPaise(summary.untagged.total);
  let untaggedCount = summary.untagged.count;

  const childOf = (id: string) => {
    for (const g of groups) {
      const child = g.children.find((c) => c.categoryId === id);
      if (child) return { g, child };
    }
    return null;
  };

  for (const c of relevant) {
    const paise = toPaise(c.amount);
    const was = c.from ? childOf(c.from) : null;
    if (was) {
      was.child.total = fromPaise(toPaise(was.child.total) - paise);
    } else {
      untaggedTotal -= paise;
      untaggedCount -= 1;
    }
    if (c.to) {
      const root = c.to.group ?? { id: c.to.id, name: c.to.name, icon: c.to.icon };
      let g = groups.find((x) => x.categoryId === root.id);
      if (!g) {
        g = { categoryId: root.id, name: root.name, icon: root.icon, total: '0.00', children: [] };
        groups.push(g);
      }
      let child = g.children.find((x) => x.categoryId === c.to?.id);
      if (!child) {
        child = { categoryId: c.to.id, name: c.to.name, icon: c.to.icon, total: '0.00' };
        g.children.push(child);
      }
      child.total = fromPaise(toPaise(child.total) + paise);
    } else {
      untaggedTotal += paise;
      untaggedCount += 1;
    }
  }

  const spend: SummaryGroup[] = [];
  for (const g of groups) {
    const children = g.children.filter((c) => toPaise(c.total) > 0n).sort(byTotalDesc);
    if (children.length === 0) continue;
    const total = children.reduce((sum, c) => sum + toPaise(c.total), 0n);
    spend.push({ ...g, total: fromPaise(total), children });
  }
  spend.sort(byTotalDesc);
  return {
    ...summary,
    spend,
    untagged: { total: fromPaise(untaggedTotal), count: untaggedCount },
  };
}

/** The header counts after the changes ("only untagged (N)"). Null when nothing changes. */
export function applyToCounts(
  counts: Counts,
  range: DayRange,
  day: string | null,
  accountId: string | null,
  changes: CategoryChange[],
): Counts | null {
  const scope = day ? { from: day, to: day } : range;
  let delta = 0;
  for (const c of changes) {
    if (!inScope(c, scope, accountId)) continue;
    if (c.from === null && c.to !== null) delta -= 1;
    if (c.from !== null && c.to === null) delta += 1;
  }
  return delta === 0 ? null : { ...counts, untagged: counts.untagged + delta };
}

/**
 * The overview after the changes. Only credits move it: a MOVEMENT credit is not income, so a
 * credit tagged into or out of a MOVEMENT category changes "in", "net" and the in-count of its
 * month. `kindOf` gives a category's effective kind (its group's); undefined for one it cannot
 * resolve, and then the overview is left to the refresh (null).
 */
export function applyToOverview(
  overview: Overview,
  accountId: string | null,
  changes: CategoryChange[],
  kindOf: (categoryId: string) => CategoryKind | undefined,
): Overview | null {
  const deltas = new Map<string, { paise: bigint; count: number }>();
  for (const c of changes) {
    if (c.direction !== 'CREDIT' || (accountId !== null && c.accountId !== accountId)) continue;
    const before = c.from ? kindOf(c.from) : undefined;
    const after = c.to ? kindOf(c.to.id) : undefined;
    if ((c.from && !before) || (c.to && !after)) return null;
    const counted = (k: CategoryKind | undefined) => k !== 'MOVEMENT';
    const diff = Number(counted(after)) - Number(counted(before));
    if (diff === 0) continue;
    const month = c.txnDate.slice(0, 7);
    const d = deltas.get(month) ?? { paise: 0n, count: 0 };
    d.paise += BigInt(diff) * toPaise(c.amount);
    d.count += diff;
    deltas.set(month, d);
  }
  if (deltas.size === 0) return null;
  const move = (m: Overview['selected']) => {
    const d = deltas.get(m.month);
    if (!d) return m;
    const incoming = toPaise(m.incoming) + d.paise;
    return {
      ...m,
      incoming: fromPaise(incoming),
      net: fromPaise(incoming - toPaise(m.outgoing)),
      incomingCount: m.incomingCount + d.count,
    };
  };
  return { window: overview.window.map(move), selected: move(overview.selected) };
}
