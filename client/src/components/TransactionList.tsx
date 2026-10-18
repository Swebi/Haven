import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownIcon, ArrowUpIcon } from '@phosphor-icons/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { maskLast4 } from '@/lib/banks';
import { forDirection, type Catalog } from '@/lib/categories';
import { formatAmount, formatDay, formatTime, formatVendor } from '@/lib/format';
import { DURATION, EASE_OUT, SPRING } from '@/lib/motion';
import { suggestCategory } from '@/lib/suggest';
import type { CategoryNode, CategoryRef, Transaction } from '@/lib/types';
import { cn, FOCUS_RING } from '@/lib/utils';
import { CategoryCombobox } from './CategoryCombobox';
import { Skeleton } from './Skeleton';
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
  /** The server's order: null = newest first. The header toggles it; the API sorts. */
  sort: Sort | null;
  onSort: (sort: Sort | null) => void;
  /** More pages exist; the list asks for the next one as its end nears the viewport. */
  hasMore: boolean;
  loadingMore: boolean;
  moreError: string | null;
  onLoadMore: () => void;
}

export type SortKey = 'date' | 'vendor' | 'amount' | 'category';
export type SortDir = 'asc' | 'desc';
export interface Sort {
  key: SortKey;
  dir: SortDir;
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
  sort,
  onSort,
  hasMore,
  loadingMore,
  moreError,
  onLoadMore,
}: Props) {
  // The whole range is never in the browser, so sorting is the API's job: the header only
  // picks the order and the list reloads from the first page.
  const toggleSort = (key: SortKey) => {
    onSort(
      sort?.key === key ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
    );
  };

  // Infinite scroll: when the end of the list comes within ~2 screens, fetch the next page.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || !hasMore || loadingMore || moreError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoadMore();
      },
      { rootMargin: '1200px 0px' },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [hasMore, loadingMore, moreError, onLoadMore, transactions.length]);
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
      <div className="label-mono border-hairline hidden grid-cols-[64px_minmax(0,1.9fr)_120px_minmax(0,1fr)] gap-x-6 border-b py-2 md:grid">
        <SortHeader label="date" k="date" sort={sort} onSort={toggleSort} />
        <SortHeader label="vendor" k="vendor" sort={sort} onSort={toggleSort} />
        <SortHeader
          label="amount"
          k="amount"
          sort={sort}
          onSort={toggleSort}
          className="justify-end"
        />
        <SortHeader
          label="category"
          k="category"
          sort={sort}
          onSort={toggleSort}
          className="pl-2.5"
        />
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
                onClick={(e) => {
                  // The category cell keeps its own click and keyboard behaviour.
                  if ((e.target as HTMLElement).closest('button, input, a, [role="combobox"]')) return;
                  setSheet({ id: t.id, query: '' });
                }}
                className={cn(
                  'cursor-pointer txn-row border-hairline grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b py-3',
                  'md:min-h-[58px] md:grid-cols-[64px_minmax(0,1.9fr)_120px_minmax(0,1fr)] md:py-1.5',
                )}
              >
                {washIds.has(t.id) && (
                  <span key={washKey} className="row-wash" aria-hidden="true" />
                )}
                <span className="text-muted-foreground order-3 font-mono text-xs tabular-nums md:order-none">
                  {formatDay(t.txnDate)}
                  {formatTime(t.receivedAt, t.txnDate) && (
                    <span className="hidden text-[11px] md:block">
                      {formatTime(t.receivedAt, t.txnDate)}
                    </span>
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
      <div ref={end} aria-hidden="true" />
      {loadingMore && (
        <ul aria-busy="true" aria-label="loading more payments">
          {[0, 1, 2].map((i) => (
            <li key={i} className="border-hairline flex items-center gap-4 border-b py-4">
              <Skeleton className="h-3 w-12" index={i} />
              <Skeleton className="h-3 flex-1" index={i + 1} />
              <Skeleton className="h-3 w-16" index={i + 2} />
            </li>
          ))}
        </ul>
      )}
      {moreError && (
        <p className="flex flex-wrap items-center gap-3 py-4 font-mono text-xs" role="alert">
          more payments did not load: {moreError}
          <button
            type="button"
            onClick={onLoadMore}
            className="focus-visible:ring-ring/50 rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px]"
          >
            try again
          </button>
        </p>
      )}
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

function SortHeader({
  label,
  k,
  sort,
  onSort,
  className,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: SortDir } | null;
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const active = sort?.key === k ? sort.dir : null;
  const Arrow = active === 'desc' ? ArrowDownIcon : ArrowUpIcon;
  return (
    <span
      className="flex"
      role="columnheader"
      aria-sort={active === 'asc' ? 'ascending' : active === 'desc' ? 'descending' : 'none'}
    >
      <button
        type="button"
        onClick={() => {
          onSort(k);
        }}
        className={cn(
          'group hover:text-foreground flex min-w-0 cursor-pointer items-center gap-1 rounded-sm',
          FOCUS_RING,
          className,
        )}
      >
        {label}
        <Arrow
          size={12}
          aria-hidden="true"
          className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </button>
    </span>
  );
}
