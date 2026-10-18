import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownIcon } from '@phosphor-icons/react/dist/csr/ArrowDown';
import { ArrowUpIcon } from '@phosphor-icons/react/dist/csr/ArrowUp';
import {
  memo,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';
import { maskLast4 } from '@/lib/banks';
import { forDirection, type Catalog } from '@/lib/categories';
import { formatAmount, formatDay, formatTime, formatVendor } from '@/lib/format';
import { DURATION, EASE_OUT, SPRING } from '@/lib/motion';
import { suggestCategory } from '@/lib/suggest';
import type { CategoryNode, CategoryRef, Transaction } from '@/lib/types';
import { cn, FOCUS_RING } from '@/lib/utils';
import {
  CategoryCell,
  CategoryPopover,
  type CategoryPopoverHandle,
  type CellActions,
} from './CategoryCombobox';
import { Skeleton } from './Skeleton';
import { TagSource } from './TagSource';
import type { NewCategoryInput } from './CreateCategoryForm';

import { TagSheet } from './lazy-chunks';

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

/**
 * The list. Rows are memoized (a tag re-renders only the rows it changes) and share ONE
 * category picker, anchored to whichever row's cell is active. Callbacks reach the latest
 * props through a ref, so they stay stable for the memoized rows.
 */
export const TransactionList = memo(function TransactionList({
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

  // The category pickers (mounted only for rows whose picker is open or fading out), and the
  // row whose picker is open.
  const picker = useRef<CategoryPopoverHandle>(null);
  const contentId = useId();
  const [pickerId, setPickerId] = useState<string | null>(null);

  // Latest props for the stable callbacks below.
  const latest = useRef({ transactions, collapseTagged, onTag });
  useEffect(() => {
    latest.current = { transactions, collapseTagged, onTag };
  });

  const focusRow = useCallback((index: number) => {
    const list = latest.current.transactions;
    // Clamp so the last row keeps focus instead of dropping it to <body>.
    const target = list[Math.min(Math.max(index, 0), list.length - 1)];
    if (target) cells.current.get(target.id)?.focus();
  }, []);

  /** Keyboard flow: after saving, jump to the next row (resolved by id before it can leave). */
  const save = useCallback((t: Transaction, category: CategoryRef | null) => {
    const { transactions: list, collapseTagged: collapse, onTag: tag } = latest.current;
    const index = list.findIndex((x) => x.id === t.id);
    const next = list[index + 1] ?? (collapse ? list[index - 1] : t);
    tag(t, category);
    requestAnimationFrame(() => {
      if (next) cells.current.get(next.id)?.focus();
    });
  }, []);

  const actions = useMemo<CellActions>(() => {
    const find = (id: string) => latest.current.transactions.find((t) => t.id === id);
    return {
      toggle: (id, el) => {
        const t = find(id);
        if (t) picker.current?.toggle(t, el);
      },
      type: (id, el, key) => {
        const t = find(id);
        if (t) picker.current?.type(t, el, key);
      },
      navigate: (id, dir) => {
        focusRow(latest.current.transactions.findIndex((t) => t.id === id) + dir);
      },
      register: (id, el) => {
        if (el) cells.current.set(id, el);
        else cells.current.delete(id);
      },
    };
  }, [focusRow]);

  // The sheet is a large tree (every category): it renders in a transition, so the click that
  // opens it is not held up by that work. It appears the same way, as soon as it is ready.
  const openSheet = useCallback((id: string) => {
    startTransition(() => {
      setSheet({ id, query: '' });
    });
  }, []);
  const browse = useCallback((t: Transaction, query: string) => {
    startTransition(() => {
      setSheet({ id: t.id, query });
    });
  }, []);
  const navigateFrom = useCallback(
    (t: Transaction, dir: -1 | 1) => {
      focusRow(latest.current.transactions.findIndex((x) => x.id === t.id) + dir);
    },
    [focusRow],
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
          {transactions.map((t) => {
            const washed = washIds.has(t.id);
            return (
              <TransactionRow
                key={t.id}
                t={t}
                stagger={staggerIndex.get(t.id)}
                collapseTagged={collapseTagged}
                washed={washed}
                washKey={washed ? washKey : 0}
                pickerOpen={pickerId === t.id}
                contentId={contentId}
                actions={actions}
                onOpenSheet={openSheet}
              />
            );
          })}
        </AnimatePresence>
      </ul>
      <CategoryPopover
        ref={picker}
        transactions={transactions}
        contentId={contentId}
        catalogs={catalogs}
        onOpenIdChange={setPickerId}
        onRowClick={openSheet}
        onSave={save}
        onBrowse={browse}
        onCreateCategory={onCreateCategory}
        onNavigate={navigateFrom}
      />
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
});

/**
 * One payment. Memoized: it re-renders only when its own payment, wash or picker state
 * changes. The ref reaches the motion.li, which AnimatePresence's popLayout needs to pop an
 * exiting row out of the flow.
 */
const TransactionRow = memo(function TransactionRow({
  ref,
  t,
  stagger,
  collapseTagged,
  washed,
  washKey,
  pickerOpen,
  contentId,
  actions,
  onOpenSheet,
}: {
  ref?: Ref<HTMLLIElement>;
  t: Transaction;
  stagger: number | undefined;
  collapseTagged: boolean;
  washed: boolean;
  washKey: number;
  pickerOpen: boolean;
  contentId: string;
  actions: CellActions;
  onOpenSheet: (id: string) => void;
}) {
  return (
    <motion.li
      ref={ref}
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
        onOpenSheet(t.id);
      }}
      className={cn(
        'txn-row border-hairline grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b py-3',
        'md:min-h-[58px] md:grid-cols-[64px_minmax(0,1.9fr)_120px_minmax(0,1fr)] md:py-1.5',
      )}
    >
      {washed && <span key={washKey} className="row-wash" aria-hidden="true" />}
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
          {t.account && !t.vpa.endsWith(t.account.last4) && <> · {maskLast4(t.account.last4)}</>}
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
        <CategoryCell transaction={t} open={pickerOpen} contentId={contentId} actions={actions} />
        <TagSource taggedBy={t.taggedBy} />
      </span>
    </motion.li>
  );
});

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
