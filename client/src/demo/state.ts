// The browser demo's database: the same fictional ledger the shared demo user has on the API
// (`api/src/data/demo-ledger.ts`, seeded exactly like `services/demo-seed.ts`), as plain arrays.
// It lives for the page's lifetime; a reload starts the demo over.

import { flattenTaxonomy, systemCategoryId } from '@api/data/categories';
import {
  buildDemoLedger,
  DEMO_ACCOUNTS,
  DEMO_BANK,
  DEMO_RULES,
  type DemoAccountKey,
} from '@api/data/demo-ledger';
import { toMerchantKey } from '@api/lib/text';
import { todayIst } from '@/lib/day';
import type { AccountKind, CategoryDirection, CategoryKind, TaggedBy } from '@/lib/types';
import { parsePaise } from './money';

export interface Cat {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  description: string;
  icon: string;
  keywords: string[];
  kind: CategoryKind;
  directions: CategoryDirection;
  sortOrder: number;
  isSystem: boolean;
  archived: boolean;
}

export interface Txn {
  id: string;
  direction: 'DEBIT' | 'CREDIT';
  paise: number;
  accountId: string | null;
  vpa: string;
  upiRef: string | null;
  merchant: string;
  merchantKey: string;
  /** YYYY-MM-DD, an IST day. */
  txnDate: string;
  /** ISO instant, like the API's `receivedAt`. */
  receivedAt: string;
  note: string | null;
  categoryId: string | null;
  taggedBy: TaggedBy | null;
}

export interface Acct {
  id: string;
  bank: string;
  kind: AccountKind;
  last4: string;
  nickname: string | null;
}

/** The pretend inbox sync: a timed job that adds a small batch when it finishes. */
export interface SyncJob {
  startedAt: number;
  month: string | null;
  applied: boolean;
  finishedAt: string | null;
}

export interface Db {
  cats: Map<string, Cat>;
  txns: Txn[];
  accts: Acct[];
  /** A vendor rule per merchant key; `seq` orders them so the newest comes first. */
  rules: Map<string, { categoryId: string; seq: number }>;
  seq: number;
  /** How many pretend syncs have added their batch. */
  liveBatches: number;
  sync: SyncJob | null;
}

export function seedDb(): Db {
  const cats = new Map<string, Cat>();
  for (const row of flattenTaxonomy()) {
    const id = systemCategoryId(row.slug);
    cats.set(id, {
      id,
      parentId: row.parentSlug ? systemCategoryId(row.parentSlug) : null,
      slug: row.slug,
      name: row.name,
      description: row.description,
      icon: row.icon,
      keywords: row.keywords,
      kind: row.kind,
      directions: row.directions,
      sortOrder: row.sortOrder,
      isSystem: true,
      archived: false,
    });
  }
  const catId = (slug: string): string => {
    const id = systemCategoryId(slug);
    if (!cats.has(id)) throw new Error(`Demo ledger refers to unknown category ${slug}`);
    return id;
  };

  const db: Db = {
    cats,
    txns: [],
    accts: [],
    rules: new Map(),
    seq: 0,
    liveBatches: 0,
    sync: null,
  };

  // Seeded together, so they share one "updated" time: the API lists them in insertion order.
  for (const rule of DEMO_RULES) {
    db.rules.set(toMerchantKey(rule.merchant), { categoryId: catId(rule.slug), seq: 0 });
  }

  const acctByKey = new Map<DemoAccountKey, Acct>();
  for (const [key, spec] of Object.entries(DEMO_ACCOUNTS) as [
    DemoAccountKey,
    (typeof DEMO_ACCOUNTS)[DemoAccountKey],
  ][]) {
    const acct: Acct = {
      id: `acct-${key}`,
      bank: DEMO_BANK,
      kind: spec.kind,
      last4: spec.last4,
      nickname: spec.nickname,
    };
    db.accts.push(acct);
    acctByKey.set(key, acct);
  }

  buildDemoLedger(todayIst()).forEach((draft, i) => {
    const source = acctByKey.get(draft.account);
    if (!source) throw new Error(`Demo ledger refers to unknown account ${draft.account}`);
    const card = draft.account === 'credit' || draft.account === 'debit';
    const seq = String(i + 1).padStart(6, '0');
    const hour = 8 + ((i * 3) % 14);
    const minute = (i * 17) % 60;
    db.txns.push({
      id: `demo-${seq}`,
      direction: draft.direction,
      paise: parsePaise(draft.amount),
      accountId: source.id,
      vpa: card ? `card ending ${source.last4}` : draft.vpa,
      upiRef: card ? null : `81${seq}0000`.slice(0, 12),
      merchant: draft.merchant,
      merchantKey: toMerchantKey(draft.merchant),
      txnDate: draft.date,
      receivedAt: new Date(
        `${draft.date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`,
      ).toISOString(),
      note: null,
      categoryId: draft.slug ? catId(draft.slug) : null,
      taggedBy: draft.taggedBy,
    });
  });

  return db;
}
