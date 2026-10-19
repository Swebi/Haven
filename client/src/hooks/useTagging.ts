import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { formatVendor, plural } from '@/lib/format';
import {
  markSoft,
  notify,
  patch,
  refresh,
  retry,
  viewKeys,
  type ListPage,
  type View,
} from '@/lib/ledgerStore';
import type { DayRange } from '@/lib/day';
import type { CategoryRef, Transaction } from '@/lib/types';

const keysOf = (view: View) =>
  view.range && view.overviewMonth
    ? viewKeys(view as View & { range: DayRange; overviewMonth: string })
    : null;

/**
 * Tagging. The rows change at once (the keyboard flow never waits, and the wash and the chip
 * crossfade play now): this payment, and the vendor's other payments the rule will retag. Then
 * the PATCH, and as soon as no tag is in flight, one refresh of the figures from the API (tags
 * that overlap share it). On an error the list reloads and a toast says so.
 */
export function useTagging(latestView: RefObject<View>) {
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
      const shown = new Set(Object.values(keysOf(view) ?? {}));
      // Other cached ranges and lists are refreshed when they are next shown.
      markSoft((k) => !shown.has(k) && !/^(months|google|categories|accounts|sync|ai)$/.test(k));
      refresh(view, ['categories', 'months'], true);
    }, 0);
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
      const view = latestView.current;
      const listKey = keysOf(view)?.list ?? null;
      // Mirror the server rule locally so the keyboard flow never waits.
      const rulesApply = (x: Transaction) =>
        category !== null &&
        applyToVendor &&
        x.id !== t.id &&
        x.merchantKey === t.merchantKey &&
        x.taggedBy !== 'USER';
      const changed = new Set<string>();
      for (const x of items) if (x.id === t.id || rulesApply(x)) changed.add(x.id);

      if (listKey) {
        patch<ListPage>(listKey, (page) => ({
          ...page,
          transactions: page.transactions
            .map((x) => {
              if (x.id === t.id) {
                return {
                  ...x,
                  ...noteChange,
                  category,
                  categoryId: category?.id ?? null,
                  taggedBy: category ? ('USER' as const) : null,
                };
              }
              if (rulesApply(x)) {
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
            .filter((x) => !(view.untagged && x.categoryId !== null))
            // With a group filter on, a row moved to another group leaves the list.
            .filter(
              (x) =>
                !(
                  view.group &&
                  x.category &&
                  (x.category.group?.id ?? x.category.id) !== view.group
                ),
            ),
        }));
        notify();
      }

      pending.current += 1;
      api<{ updatedOthers: number }>(`/transactions/${t.id}`, {
        method: 'PATCH',
        body: { categoryId: category?.id ?? null, applyToVendor, ...noteChange },
      })
        .then(
          ({ updatedOthers }) => {
            toast(
              category
                ? `tagged ${formatVendor(t.merchant)} as ${category.name}${updatedOthers > 0 ? `, and ${plural(updatedOthers, 'other payment')}` : ''}`
                : `cleared the category for ${formatVendor(t.merchant)}`,
            );
          },
          (err: unknown) => {
            toast.error(`${formatVendor(t.merchant)} was not tagged`, {
              description: errorMessage(err),
            });
            if (listKey) retry([listKey]);
          },
        )
        .finally(settle);
      return changed;
    },
    [settle, latestView],
  );

  return { tag };
}
