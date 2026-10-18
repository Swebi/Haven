import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { maskLast4 } from '@/lib/banks';
import { forDirection, type Catalog } from '@/lib/categories';
import { formatAmount, formatDay, formatTime, formatVendor } from '@/lib/format';
import { DURATION, EASE_OUT, SPRING } from '@/lib/motion';
import { suggestCategory } from '@/lib/suggest';
import type { CategoryNode, CategoryRef, Transaction } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CategoryCombobox } from './CategoryCombobox';
import { TagSource } from './TagSource';
import type { NewCategoryInput } from './CreateCategoryForm';

// The full picker is only fetched when someone opens it, so the ledger loads without it.
const TagSheet = lazy(() => import('./TagSheet'));

interface Props {
  transactions: Transaction[];
  catalog: Catalog;
  dimmed: boolean;
  /** "Only untagged" is on: a row that gets tagged collapses out of the list. */
  collapseTagged: boolean;
  /** Rows that were just tagged get a brief sage wash. A new `washKey` replays it. */
  washIds: ReadonlySet<string>;
  washKey: number;
  onTag: (
    transaction: Transaction,
    category: CategoryRef | null,
    options?: { note?: string | null; applyToVendor?: boolean },
  ) => void;
  onCreateCategory: (input: NewCategoryInput) => Promise<CategoryNode>;
}

/** On first load only the first dozen rows rise in, one after another. */
const STAGGER_ROWS = 12;
const STAGGER_SECONDS = 0.035;

export function TransactionList({
  transactions,
  catalog,
  dimmed,
  collapseTagged,
  washIds,
  washKey,
  onTag,
  onCreateCategory,
}: Props) {
  const [sheet, setSheet] = useState<{ id: string; query: string } | null>(null);
  const sheetTxn = sheet ? transactions.find((t) => t.id === sheet.id) : undefined;
  // Each payment only sees categories that fit its direction: debits never get Income.
  const catalogs = useMemo(
    () => ({ DEBIT: forDirection(catalog, 'DEBIT'), CREDIT: forDirection(catalog, 'CREDIT') }),
    [catalog],
  );
  const cells = useRef(new Map<string, HTMLButtonElement>());
  // Fixed at mount: rows that arrive later (a sync, a filter) appear without re-staggering.
  const [staggerIndex] = useState(
    () => new Map(transactions.slice(0, STAGGER_ROWS).map((t, i) => [t.id, i])),
  );

  const focusRow = useCallback(
    (index: number) => {
      // Clamp so the last row keeps focus instead of dropping it to <body>.
      const target = transactions[Math.min(Math.max(index, 0), transactions.length - 1)];
      if (target) cells.current.get(target.id)?.focus();
    },
    [transactions],
  );

  return (
    <div className={cn('transition-opacity', dimmed && 'opacity-60')}>
      <div
        className="label-mono border-hairline hidden gap-x-6 grid-cols-[96px_minmax(0,1.9fr)_120px_minmax(0,1fr)] border-b py-2 md:grid"
        aria-hidden="true"
      >
        <span>date</span>
        <span>vendor</span>
        <span className="text-right">amount</span>
        <span className="pl-2.5">category</span>
      </div>
      <ul aria-label="transactions" className="relative">
        <AnimatePresence mode="popLayout">
          {transactions.map((t, index) => {
            const stagger = staggerIndex.get(t.id);
            return (
              <motion.li
                key={t.id}
                layout={collapseTagged ? 'position' : false}
                initial={stagger === undefined ? false : { opacity: 0, y: 8 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  transition: {
                    duration: DURATION.slow,
                    ease: EASE_OUT,
                    delay: (stagger ?? 0) * STAGGER_SECONDS,
                  },
                }}
                exit={{ opacity: 0, scale: 0.98, transition: { duration: DURATION.fast } }}
                transition={{ layout: SPRING }}
                className={cn(
                  'txn-row border-hairline grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b py-3',
                  'md:min-h-[58px] md:py-1.5 md:grid-cols-[96px_minmax(0,1.9fr)_120px_minmax(0,1fr)] md:py-1.5',
                )}
              >
                {washIds.has(t.id) && (
                  <span key={washKey} className="row-wash" aria-hidden="true" />
                )}
                <span className="text-muted-foreground order-3 font-mono text-xs tabular-nums md:order-none">
                  {formatDay(t.txnDate)}
                  {formatTime(t.receivedAt, t.txnDate) && (
                    <span className="hidden text-[11px] md:block">{formatTime(t.receivedAt, t.txnDate)}</span>
                  )}
                </span>
                <span className="order-1 min-w-0 md:order-none">
                  <span className="block truncate text-sm" title={formatVendor(t.merchant)}>
                    {formatVendor(t.merchant)}
                  </span>
                  <span
                    className="text-muted-foreground hidden truncate font-mono text-[11px] md:block"
                    title={t.vpa}
                  >
                    {t.vpa}
                    {t.account && !t.vpa.endsWith(t.account.last4) && (
                      <> · {maskLast4(t.account.last4)}</>
                    )}
                  </span>
                </span>
                <span
                  className={cn(
                    'order-2 text-right font-mono text-sm tabular-nums md:order-none',
                    t.direction === 'CREDIT' && 'text-muted-foreground',
                  )}
                >
                  {t.direction === 'CREDIT' ? '+' : ''}
                  {formatAmount(t.amount)}
                </span>
                <span className="order-4 -mr-2.5 flex min-w-0 items-center justify-between gap-2 justify-self-end md:order-none md:mr-0 md:justify-self-stretch">
                  <CategoryCombobox
                    ref={(el) => {
                      if (el) cells.current.set(t.id, el);
                      else cells.current.delete(t.id);
                    }}
                    transaction={t}
                    catalog={catalogs[t.direction]}
                    suggestion={suggestCategory(t.merchantKey, catalogs[t.direction])}
                    onCreateCategory={onCreateCategory}
                    onBrowse={(query) => {
                      setSheet({ id: t.id, query });
                    }}
                    onSave={(category) => {
                      // Keyboard flow: after saving, jump to the next row. Resolve it by id now,
                      // because with "only untagged" this row is about to leave the list.
                      const next =
                        transactions[index + 1] ?? (collapseTagged ? transactions[index - 1] : t);
                      onTag(t, category);
                      requestAnimationFrame(() => {
                        if (next) cells.current.get(next.id)?.focus();
                      });
                    }}
                    onNavigate={(dir) => {
                      focusRow(index + dir);
                    }}
                  />
                  <TagSource taggedBy={t.taggedBy} />
                </span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {sheetTxn && (
        <Suspense fallback={null}>
          <TagSheet
            key={sheetTxn.id}
            transaction={sheetTxn}
            catalog={catalogs[sheetTxn.direction]}
            suggestion={suggestCategory(sheetTxn.merchantKey, catalogs[sheetTxn.direction])}
            initialQuery={sheet?.query}
            onCreateCategory={onCreateCategory}
            onClose={() => {
              // Back to the cell that opened the sheet.
              const id = sheetTxn.id;
              setSheet(null);
              requestAnimationFrame(() => cells.current.get(id)?.focus());
            }}
            onConfirm={({ category, note, applyToVendor }) => {
              const index = transactions.findIndex((x) => x.id === sheetTxn.id);
              const next =
                transactions[index + 1] ?? (collapseTagged ? transactions[index - 1] : sheetTxn);
              setSheet(null);
              onTag(sheetTxn, category, { note, applyToVendor });
              requestAnimationFrame(() => cells.current.get((next ?? sheetTxn).id)?.focus());
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
