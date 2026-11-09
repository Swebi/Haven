// The ledger's read models over the in-memory demo, one function per figure. Each mirrors its
// twin in `api/src/services/ledger.ts` and `cashflow.ts` (same rules, same wire shapes), with
// the Postgres queries replaced by loops over `db.txns`. The one definition of money in and out
// is `inFlow`: every debit counts; a credit counts unless its group is MOVEMENT.

import { addDays } from '@/lib/day';
import { shiftMonth } from '@/lib/format';
import type {
  Account,
  CashflowMonth,
  CategoriesResponse,
  CategoryNode,
  Counts,
  DaysResponse,
  MonthsResponse,
  Overview,
  Summary,
  SummaryGroup,
  Transaction,
} from '@/lib/types';
import { formatPaise } from './money';
import type { Cat, Db, Txn } from './state';

/** Days [gte, lte], both inclusive. An empty window has gte after lte. */
export interface Window {
  gte: string;
  lte: string;
}

/** The list's days: the range, or the heatmap's ?day= inside it (outside it: nothing). */
export function listWindow(from: string, to: string, day: string | null): Window {
  if (day === null) return { gte: from, lte: to };
  return day >= from && day <= to ? { gte: day, lte: day } : { gte: day, lte: addDays(day, -1) };
}

/** A payment in the window, for the account when one is picked. */
export function matches(t: Txn, w: Window, accountId: string | null): boolean {
  return (
    t.txnDate >= w.gte && t.txnDate <= w.lte && (accountId === null || t.accountId === accountId)
  );
}

const rangeWindow = (from: string, to: string): Window => ({ gte: from, lte: to });

function parentOf(db: Db, c: Cat): Cat | null {
  return c.parentId ? (db.cats.get(c.parentId) ?? null) : null;
}

/** A payment's kind is its group's kind; untagged payments have none. */
function kindOf(db: Db, t: Txn) {
  const c = t.categoryId ? db.cats.get(t.categoryId) : undefined;
  if (!c) return null;
  return (parentOf(db, c) ?? c).kind;
}

/** Money in and out: every debit, and every credit that is not a MOVEMENT (transfer) credit. */
function inFlow(db: Db, t: Txn): boolean {
  return t.direction === 'DEBIT' || kindOf(db, t) !== 'MOVEMENT';
}

// ---- payments -------------------------------------------------------------------------------

/** A payment on the wire: the list's rows and the tag endpoint's answer. */
export function wireTxn(db: Db, t: Txn): Transaction {
  const acct = t.accountId ? db.accts.find((a) => a.id === t.accountId) : undefined;
  const c = t.categoryId ? db.cats.get(t.categoryId) : undefined;
  const g = c ? parentOf(db, c) : null;
  return {
    id: t.id,
    direction: t.direction,
    amount: formatPaise(t.paise),
    accountId: t.accountId,
    account: acct
      ? {
          id: acct.id,
          bank: acct.bank,
          kind: acct.kind,
          last4: acct.last4,
          nickname: acct.nickname,
        }
      : null,
    vpa: t.vpa,
    upiRef: t.upiRef,
    merchant: t.merchant,
    merchantKey: t.merchantKey,
    txnDate: t.txnDate,
    receivedAt: t.receivedAt,
    note: t.note,
    categoryId: t.categoryId,
    category: c
      ? {
          id: c.id,
          name: c.name,
          icon: c.icon,
          group: g ? { id: g.id, name: g.name, icon: g.icon } : null,
        }
      : null,
    taggedBy: t.taggedBy,
  };
}

// ---- months, accounts, categories -----------------------------------------------------------

/** Months with payments (newest first) and the first payment's day. */
export function monthsFor(db: Db, accountId: string | null = null): MonthsResponse {
  const byMonth = new Map<string, { count: number; untagged: number }>();
  let first: string | null = null;
  for (const t of db.txns) {
    if (accountId !== null && t.accountId !== accountId) continue;
    const m = byMonth.get(t.txnDate.slice(0, 7)) ?? { count: 0, untagged: 0 };
    m.count += 1;
    if (t.categoryId === null) m.untagged += 1;
    byMonth.set(t.txnDate.slice(0, 7), m);
    if (first === null || t.txnDate < first) first = t.txnDate;
  }
  const months = [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([month, m]) => ({ month, count: m.count, untagged: m.untagged }));
  return { months, firstDate: first };
}

const RECENT_LIMIT = 6;

function node(c: Cat, usage: Map<string, number>): CategoryNode {
  return {
    id: c.id,
    parentId: c.parentId,
    slug: c.slug,
    name: c.name,
    description: c.description,
    icon: c.icon,
    keywords: c.keywords,
    kind: c.kind,
    directions: c.directions,
    isSystem: c.isSystem,
    usageCount: usage.get(c.id) ?? 0,
    children: [],
  };
}

/** One category as the API sends a new one: nothing is tagged with it yet. */
export const freshNode = (c: Cat): CategoryNode => node(c, new Map());

/** The tree of visible categories with how often each is used, and the recently used ones. */
export function categoryTreeFor(db: Db): CategoriesResponse {
  const usage = new Map<string, number>();
  for (const t of db.txns)
    if (t.categoryId) usage.set(t.categoryId, (usage.get(t.categoryId) ?? 0) + 1);

  const rows = [...db.cats.values()]
    .filter((c) => !c.archived)
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const nodes = new Map(rows.map((c) => [c.id, node(c, usage)]));
  const roots: CategoryNode[] = [];
  for (const n of nodes.values()) {
    if (n.parentId === null) roots.push(n);
    else nodes.get(n.parentId)?.children.push(n);
  }

  const recent: string[] = [];
  for (const rule of [...db.rules.values()].sort((a, b) => b.seq - a.seq)) {
    if (nodes.has(rule.categoryId) && !recent.includes(rule.categoryId))
      recent.push(rule.categoryId);
    if (recent.length === RECENT_LIMIT) break;
  }
  return { categories: roots, recent };
}

const KIND_ORDER = { ACCOUNT: 0, CREDIT_CARD: 1, DEBIT_CARD: 2 } as const;

/** Bank accounts first, then credit cards, then debit cards. */
export function accountsFor(db: Db): { accounts: Account[] } {
  const rows = db.accts.map((a): Account => {
    let count = 0;
    let first: string | null = null;
    let last: string | null = null;
    for (const t of db.txns) {
      if (t.accountId !== a.id) continue;
      count += 1;
      if (first === null || t.txnDate < first) first = t.txnDate;
      if (last === null || t.txnDate > last) last = t.txnDate;
    }
    return {
      id: a.id,
      bank: a.bank,
      kind: a.kind,
      last4: a.last4,
      nickname: a.nickname,
      paymentCount: count,
      firstPaymentDate: first,
      lastPaymentDate: last,
    };
  });
  rows.sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (b.lastPaymentDate ?? '').localeCompare(a.lastPaymentDate ?? '') ||
      a.last4.localeCompare(b.last4),
  );
  return { accounts: rows };
}

// ---- cash flow ------------------------------------------------------------------------------

function cashflowMonth(db: Db, month: string, accountId: string | null): CashflowMonth {
  let incoming = 0;
  let outgoing = 0;
  let incomingCount = 0;
  let outgoingCount = 0;
  for (const t of db.txns) {
    if (t.txnDate.slice(0, 7) !== month || (accountId !== null && t.accountId !== accountId))
      continue;
    if (!inFlow(db, t)) continue;
    if (t.direction === 'CREDIT') {
      incoming += t.paise;
      incomingCount += 1;
    } else {
      outgoing += t.paise;
      outgoingCount += 1;
    }
  }
  return {
    month,
    incoming: formatPaise(incoming),
    outgoing: formatPaise(outgoing),
    net: formatPaise(incoming - outgoing),
    incomingCount,
    outgoingCount,
  };
}

/** The chart always shows this many months, ending at the current calendar month. */
const WINDOW_MONTHS = 6;

/** The current month and the 5 before it (oldest first, zero-filled), and the selected month. */
export function overviewFor(
  db: Db,
  month: string,
  accountId: string | null,
  today: string,
): Overview {
  const last = today.slice(0, 7);
  const window: CashflowMonth[] = [];
  for (let i = WINDOW_MONTHS - 1; i >= 0; i -= 1) {
    window.push(cashflowMonth(db, shiftMonth(last, -i), accountId));
  }
  return {
    window,
    selected: window.find((w) => w.month === month) ?? cashflowMonth(db, month, accountId),
  };
}

// ---- ranges ---------------------------------------------------------------------------------

/** The heatmap: spent and payments per day of the range (sparse: only days with a payment). */
export function daysFor(db: Db, from: string, to: string, accountId: string | null): DaysResponse {
  const w = rangeWindow(from, to);
  const byDay = new Map<string, { spent: number; count: number; hasUntagged: boolean }>();
  for (const t of db.txns) {
    if (!matches(t, w, accountId)) continue;
    const d = byDay.get(t.txnDate) ?? { spent: 0, count: 0, hasUntagged: false };
    d.count += 1;
    if (t.direction === 'DEBIT') d.spent += t.paise;
    if (t.categoryId === null) d.hasUntagged = true;
    byDay.set(t.txnDate, d);
  }
  const days = [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, d]) => ({
      date,
      spent: formatPaise(d.spent),
      hasUntagged: d.hasUntagged,
      count: d.count,
    }));
  return { from, to, days };
}

/** The transactions header counts: payments in the window, and its untagged and incoming parts. */
export function countsFor(
  db: Db,
  from: string,
  to: string,
  day: string | null,
  accountId: string | null,
): Counts {
  const w = listWindow(from, to, day);
  const counts: Counts = { count: 0, untagged: 0, incoming: 0 };
  for (const t of db.txns) {
    if (!matches(t, w, accountId)) continue;
    counts.count += 1;
    if (t.categoryId === null) counts.untagged += 1;
    if (t.direction === 'CREDIT') counts.incoming += 1;
  }
  return counts;
}

interface Group {
  categoryId: string;
  name: string;
  icon: string;
  total: number;
  children: { categoryId: string; name: string; icon: string; total: number }[];
}

/** Spending by group (with subcategories), the untagged part, and the total spent. */
export function summaryFor(db: Db, from: string, to: string, accountId: string | null): Summary {
  const w = rangeWindow(from, to);
  let spent = 0;
  const sums = new Map<string | null, { total: number; count: number }>();
  for (const t of db.txns) {
    if (t.direction !== 'DEBIT' || !matches(t, w, accountId)) continue;
    spent += t.paise;
    const s = sums.get(t.categoryId) ?? { total: 0, count: 0 };
    s.total += t.paise;
    s.count += 1;
    sums.set(t.categoryId, s);
  }

  const groups = new Map<string, Group>();
  let untaggedTotal = 0;
  let untaggedCount = 0;
  for (const [categoryId, s] of sums) {
    const cat = categoryId ? db.cats.get(categoryId) : undefined;
    if (!cat) {
      untaggedTotal += s.total;
      untaggedCount += s.count;
      continue;
    }
    const root = parentOf(db, cat) ?? cat;
    const g = groups.get(root.id) ?? {
      categoryId: root.id,
      name: root.name,
      icon: root.icon,
      total: 0,
      children: [],
    };
    g.total += s.total;
    g.children.push({ categoryId: cat.id, name: cat.name, icon: cat.icon, total: s.total });
    groups.set(root.id, g);
  }

  const byTotalDesc = <T extends { total: number }>(a: T, b: T) => b.total - a.total;
  const wire = (g: Group): SummaryGroup => ({
    categoryId: g.categoryId,
    name: g.name,
    icon: g.icon,
    total: formatPaise(g.total),
    children: g.children.sort(byTotalDesc).map((c) => ({ ...c, total: formatPaise(c.total) })),
  });

  return {
    from,
    to,
    total: formatPaise(spent),
    spend: [...groups.values()].sort(byTotalDesc).map(wire),
    untagged: { total: formatPaise(untaggedTotal), count: untaggedCount },
  };
}
