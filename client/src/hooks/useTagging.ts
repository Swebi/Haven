import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import type { Catalog } from '@/lib/categories';
import {
  applyToCounts,
  applyToOverview,
  applyToSummary,
  invert,
  type CategoryChange,
} from '@/lib/figures';
import { formatVendor, plural } from '@/lib/format';
import {
  forEachEntry,
  markSoft,
  notify,
  patch,
  read,
  refresh,
  retry,
  viewKeys,
  type ListPage,
  type View,
} from '@/lib/ledgerStore';
import type {
  CategoryKind,
  CategoryRef,
  Counts,
  Overview,
  Summary,
  Transaction,
} from '@/lib/types';
import type { DayRange } from '@/lib/day';

interface TagAnswer {
  updatedOthers: number;
  others: {
    id: string;
    amount: string;
    direction: 'DEBIT' | 'CREDIT';
    txnDate: string;
    accountId: string | null;
    previousCategoryId: string | null;
  }[];
}

/** Waits this long after the last tag settles before asking the API for what changed. */
const REFRESH_DELAY_MS = 300;

/** Applies category changes to every cached summary, header count and overview. */
function applyFigures(changes: CategoryChange[], kindOf: (id: string) => CategoryKind | undefined) {
  if (changes.length === 0) return;
  forEachEntry('summary|', (key) => {
    const accountId = key.split('|')[3] || null;
    patch<Summary>(key, (s) => applyToSummary(s, accountId, changes));
  });
  forEachEntry('counts|', (key) => {
    const [, from = '', to = '', day, accountId] = key.split('|');
    patch<Counts>(key, (c) =>
      applyToCounts(c, { from, to }, day || null, accountId || null, changes),
    );
  });
  forEachEntry('overview|', (key) => {
    const accountId = key.split('|')[2] || null;
    patch<Overview>(key, (o) => applyToOverview(o, accountId, changes, kindOf));
  });
}

/**
 * Tagging, optimistically. The rows, the summary, the header counts and the overview change
 * the moment a payment is tagged (so the wash and the tweens play at once), the PATCH goes out,
 * and its answer settles the vendor's other payments. On an error everything is put back and a
 * toast says so. One refresh of the current figures follows ~300ms after the last tag settles,
 * for what local math cannot know (the heatmap's untagged dots, the "recent" categories).
 */
export function useTagging(catalog: Catalog, latestView: RefObject<View>) {
  const catalogRef = useRef(catalog);
  useEffect(() => {
    catalogRef.current = catalog;
  }, [catalog]);
  const pending = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const settle = useCallback(() => {
    pending.current -= 1;
    if (pending.current > 0) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const view = latestView.current;
      const current =
        view.range && view.overviewMonth
          ? new Set(
              Object.values(viewKeys(view as View & { range: DayRange; overviewMonth: string })),
            )
          : new Set<string>();
      // Other ranges and lists are refreshed silently when they are next shown.
      markSoft(
        (k) =>
          !current.has(k) &&
          ['summary|', 'counts|', 'overview|', 'days|', 'list|'].some((p) => k.startsWith(p)),
      );
      refresh(view, ['categories', 'months'], true);
    }, REFRESH_DELAY_MS);
  }, [latestView]);

  const tag = useCallback(
    (
      t: Transaction,
      category: CategoryRef | null,
      options: { note?: string | null; applyToVendor?: boolean },
      items: Transaction[],
    ): ReadonlySet<string> => {
      const applyToVendor = options.applyToVendor ?? true;
      const noteChange = options.note === undefined ? {} : { note: options.note };
      const cat = catalogRef.current;
      const kindOf = (id: string) => {
        const f = cat.byId.get(id);
        return f ? (f.group?.kind ?? f.node.kind) : undefined;
      };
      // The server's rule: hand-tagged rows keep their category, and a category only lands on
      // payments whose direction it allows.
      const directions = category ? cat.byId.get(category.id)?.node.directions : undefined;
      const rulesApply = (x: Transaction) =>
        category !== null &&
        applyToVendor &&
        x.id !== t.id &&
        x.merchantKey === t.merchantKey &&
        x.taggedBy !== 'USER' &&
        (directions === undefined || directions === 'BOTH' || directions === x.direction);

      const changed = new Set<string>();
      for (const x of items) if (x.id === t.id || rulesApply(x)) changed.add(x.id);

      // Every cached list: the same edit, and the same filters (only untagged, one group).
      const previousRows = new Map<string, Transaction>();
      const before = new Map<string, { was: ListPage; now: ListPage }>();
      forEachEntry('list|', (key) => {
        const q = new URLSearchParams(key.slice('list|'.length));
        const untaggedOnly = q.get('untagged') === '1';
        const groupId = q.get('group');
        patch<ListPage>(key, (page) => {
          const transactions = page.transactions
            .map((x) => {
              if (x.id === t.id) {
                previousRows.set(x.id, x);
                return {
                  ...x,
                  ...noteChange,
                  category,
                  categoryId: category?.id ?? null,
                  taggedBy: category ? ('USER' as const) : null,
                };
              }
              if (rulesApply(x)) {
                previousRows.set(x.id, x);
                return {
                  ...x,
                  category,
                  categoryId: category?.id ?? null,
                  taggedBy: 'RULE' as const,
                };
              }
              return x;
            })
            // With "only untagged" on, a tagged row leaves the list (it collapses out).
            .filter((x) => !(untaggedOnly && x.categoryId !== null))
            // With a group filter on, a row moved to another group leaves the list.
            .filter(
              (x) =>
                !(groupId && x.category && (x.category.group?.id ?? x.category.id) !== groupId),
            );
          const now = { ...page, transactions };
          before.set(key, { was: page, now });
          return now;
        });
      });

      const target: CategoryChange[] =
        t.categoryId === (category?.id ?? null)
          ? []
          : [
              {
                amount: t.amount,
                direction: t.direction,
                txnDate: t.txnDate,
                accountId: t.accountId,
                from: t.categoryId,
                to: category,
              },
            ];
      applyFigures(target, kindOf);
      notify();

      pending.current += 1;
      api<TagAnswer>(`/transactions/${t.id}`, {
        method: 'PATCH',
        body: { categoryId: category?.id ?? null, applyToVendor, ...noteChange },
      })
        .then(
          ({ updatedOthers, others }) => {
            if (category) {
              // Settle the vendor's other rows on the server's answer: the ones it retagged,
              // and back to how they were for any the local rule guessed wrong.
              const retagged = new Set(others.map((o) => o.id));
              forEachEntry('list|', (key) => {
                patch<ListPage>(key, (page) => {
                  const transactions = page.transactions.map((x) => {
                    if (x.id === t.id) return x;
                    if (
                      retagged.has(x.id) &&
                      (x.categoryId !== category.id || x.taggedBy !== 'RULE')
                    ) {
                      return { ...x, category, categoryId: category.id, taggedBy: 'RULE' as const };
                    }
                    const was = previousRows.get(x.id);
                    if (!retagged.has(x.id) && was) {
                      return was;
                    }
                    return x;
                  });
                  const touched = transactions.some((x, i) => x !== page.transactions[i]);
                  return touched ? { ...page, transactions } : null;
                });
              });
              applyFigures(
                others.map((o) => ({ ...o, from: o.previousCategoryId, to: category })),
                kindOf,
              );
              notify();
            }
            toast(
              category
                ? `tagged ${formatVendor(t.merchant)} as ${category.name}${updatedOthers > 0 ? `, and ${plural(updatedOthers, 'other payment')}` : ''}`
                : `cleared the category for ${formatVendor(t.merchant)}`,
            );
          },
          (err: unknown) => {
            // Put everything back. A list that changed again since is reloaded instead.
            for (const [key, { was, now }] of before) {
              if (read<ListPage>(key)?.data === now) patch<ListPage>(key, () => was);
              else retry([key]);
            }
            applyFigures(
              target.map((c) => invert(c, t.category)),
              kindOf,
            );
            notify();
            toast.error(`${formatVendor(t.merchant)} was not tagged`, {
              description: errorMessage(err),
            });
          },
        )
        .finally(settle);
      return changed;
    },
    [settle],
  );

  return { tag };
}
