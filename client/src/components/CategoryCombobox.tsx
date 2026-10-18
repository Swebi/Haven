import { Plus } from '@/components/icons/lucide';
import { AnimatePresence, motion } from 'motion/react';
import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react';
import type { Catalog } from '@/lib/categories';
import type { Transaction } from '@/lib/types';
import { formatVendor } from '@/lib/format';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { CategoryIcon } from './icons/CategoryIcon';
import type { PickerCallbacks, Session, SessionHandle } from './CategoryPickerSession';
import { PickerSession } from './lazy-chunks';

/** What a row's category cell asks of the list (stable callbacks, keyed by payment id). */
export interface CellActions {
  /** A click, Enter or Space: open the picker on this row, or close it if it is open here. */
  toggle: (id: string, el: HTMLButtonElement) => void;
  /** A printable key on the cell: open the picker with it typed (or add it, if open). */
  type: (id: string, el: HTMLButtonElement, key: string) => void;
  /** Move focus to the previous/next row's category cell. */
  navigate: (id: string, direction: -1 | 1) => void;
  /** The cell's button, for keyboard focus moves. */
  register: (id: string, el: HTMLButtonElement | null) => void;
}

/**
 * The category cell of one row: the picker's trigger button, exactly as it always looked (the
 * attributes a Radix trigger carries included, so the open row keeps its muted background), and
 * the chip crossfade. It mounts no popover: ONE picker per list (`CategoryPopover`) opens
 * against whichever cell is active, so a long list does not carry a popover per row.
 */
export const CategoryCell = memo(function CategoryCell({
  transaction,
  open,
  contentId,
  actions,
}: {
  transaction: Transaction;
  /** The picker is open on this row. */
  open: boolean;
  contentId: string;
  actions: CellActions;
}) {
  const current = transaction.category;
  const tagged = current !== null;
  const id = transaction.id;
  const ref = useCallback(
    (el: HTMLButtonElement | null) => {
      actions.register(id, el);
    },
    [actions, id],
  );

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      actions.navigate(id, 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      actions.navigate(id, -1);
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== ' ') {
      // Typing on a focused cell opens the picker with that character already entered.
      e.preventDefault();
      actions.type(id, e.currentTarget, e.key);
    }
  }

  return (
    <button
      ref={ref}
      type="button"
      data-slot="popover-trigger"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? `${contentId}-${id}` : undefined}
      data-state={open ? 'open' : 'closed'}
      onClick={(e) => {
        actions.toggle(id, e.currentTarget);
      }}
      onKeyDown={onKeyDown}
      aria-label={
        tagged
          ? `category for ${formatVendor(transaction.merchant)}: ${current.group ? `${current.group.name}, ` : ''}${current.name}. press enter to change.`
          : `no category for ${formatVendor(transaction.merchant)}. press enter or start typing to add one.`
      }
      className={cn(
        'group flex h-8 w-full min-w-0 items-center gap-2 rounded-full px-2.5 text-left text-sm outline-none',
        'hover:bg-muted focus-visible:ring-ring/50 data-[state=open]:bg-muted focus-visible:ring-[3px]',
      )}
    >
      {/* No category is a quiet state: a faint dashed "+" chip that says "add category" only
          on row hover or focus. Tagging morphs it into the category (crossfade). */}
      <AnimatePresence mode="popLayout" initial={false}>
        {tagged ? (
          <motion.span
            key={current.id}
            className="flex min-w-0 items-center gap-2"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
          >
            <CategoryIcon icon={current.icon} size={15} />
            <span className="min-w-0 truncate font-mono text-xs">{current.name}</span>
            {current.group && (
              <span className="text-muted-foreground hidden min-w-0 truncate font-mono text-[11px] md:inline">
                {current.group.name}
              </span>
            )}
          </motion.span>
        ) : (
          <motion.span
            key="none"
            className="add-chip text-muted-foreground border-neutral-dot/60 inline-flex h-6 items-center rounded-full border border-dashed px-1.5 font-mono text-[11px]"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
          >
            <Plus aria-hidden="true" className="size-3 shrink-0" strokeWidth={1.5} />
            <span className="add-chip-label">add category</span>
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
});

/** The list drives the picker through this handle. */
export interface CategoryPopoverHandle {
  toggle: (transaction: Transaction, el: HTMLButtonElement) => void;
  type: (transaction: Transaction, el: HTMLButtonElement, key: string) => void;
}

/** How long a closed picker stays mounted: its fade-out is 120ms. */
const CLOSED_KEEP_MS = 400;

/**
 * The category pickers of a list. A picker is mounted when a row's cell opens it and unmounted
 * shortly after it closes and fades out, exactly like the per-row pickers it replaces, but
 * without a popover sitting in every row. Opening the next row while the previous picker is
 * still fading out mounts a fresh one (so focus moves into its search, as it always did);
 * reopening the same row reuses its picker.
 */
export function CategoryPopover({
  ref,
  transactions,
  contentId,
  catalogs,
  onOpenIdChange,
  ...callbacks
}: PickerCallbacks & {
  ref?: Ref<CategoryPopoverHandle>;
  /** The list's payments, to show each picker's payment as it is now. */
  transactions: Transaction[];
  /** The id prefix for the pickers' content (each cell points at `${contentId}-${id}`). */
  contentId: string;
  /** Categories that fit each direction. */
  catalogs: Record<Transaction['direction'], Catalog>;
  /** The row the open picker belongs to (its cell shows `data-state="open"`), or null. */
  onOpenIdChange: (id: string | null) => void;
}) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const handles = useRef(new Map<string, SessionHandle>());
  const openIds = useRef(new Set<string>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const t of pending.values()) clearTimeout(t);
    };
  }, []);

  const onSessionOpenChange = useCallback(
    (id: string, open: boolean) => {
      clearTimeout(timers.current.get(id));
      if (open) {
        openIds.current.add(id);
        onOpenIdChange(id);
        return;
      }
      openIds.current.delete(id);
      onOpenIdChange(openIds.current.size ? ([...openIds.current].at(-1) ?? null) : null);
      timers.current.set(
        id,
        setTimeout(() => {
          if (!openIds.current.has(id)) setSessions((all) => all.filter((x) => x.id !== id));
        }, CLOSED_KEEP_MS),
      );
    },
    [onOpenIdChange],
  );

  const start = (t: Transaction, el: HTMLButtonElement, initialKey: string | null) => {
    clearTimeout(timers.current.get(t.id));
    openIds.current.add(t.id);
    onOpenIdChange(t.id);
    setSessions((all) => [
      ...all.filter((x) => x.id !== t.id),
      { id: t.id, transaction: t, el, initialKey },
    ]);
  };

  useImperativeHandle(ref, () => ({
    toggle(t, el) {
      const h = handles.current.get(t.id);
      if (h) h.toggle(el);
      else start(t, el, null);
    },
    type(t, el, key) {
      const h = handles.current.get(t.id);
      if (h) h.type(el, key);
      else start(t, el, key);
    },
  }));

  return (
    <Suspense fallback={null}>
      {sessions.map((session) => {
        const t = transactions.find((x) => x.id === session.id) ?? session.transaction;
        return (
          <PickerSession
            key={session.id}
            ref={(h: SessionHandle | null) => {
              if (h) handles.current.set(session.id, h);
              else handles.current.delete(session.id);
            }}
            session={session}
            transaction={t}
            contentId={`${contentId}-${session.id}`}
            catalog={catalogs[t.direction]}
            onOpenChange={onSessionOpenChange}
            {...callbacks}
          />
        );
      })}
    </Suspense>
  );
}
