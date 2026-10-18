import { Check, ChevronRight, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import {
  hasExactName,
  searchCategories,
  toRef,
  type Catalog,
  type FlatCategory,
} from '@/lib/categories';
import type { CategoryNode, CategoryRef, Transaction } from '@/lib/types';
import { formatVendor } from '@/lib/format';
import { suggestCategory } from '@/lib/suggest';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { CategoryIcon } from './icons/CategoryIcon';
import { CreateCategoryForm, type NewCategoryInput } from './CreateCategoryForm';

const CLEAR = '__clear__';
const BROWSE = '__browse__';
const CREATE = '__create__';
const MAX_RESULTS = 40;
const ALL_PREFIX = 'all:';

/** "Food & Drinks › Tea & Coffee": the group is quiet, the name is not. */
export function CategoryPath({ flat, className }: { flat: FlatCategory; className?: string }) {
  return (
    <span className={cn('min-w-0 truncate', className)}>
      {flat.group && <span className="text-muted-foreground">{flat.group.name} › </span>}
      {flat.node.name}
    </span>
  );
}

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

interface PickerCallbacks {
  /**
   * A click inside the picker that is not on a button, input or link. Each picker used to live
   * inside its row, and React bubbles portal events through the React tree, so such a click
   * also reached the row and opened the full tag sheet (e.g. after clicking a category with the
   * mouse). Reproduced exactly; see docs/performance (a candidate fix, not a performance change).
   */
  onRowClick: (id: string) => void;
  onCreateCategory: (input: NewCategoryInput) => Promise<CategoryNode>;
  /** null clears the payment's category. */
  onSave: (transaction: Transaction, category: CategoryRef | null) => void;
  /** Open the full sheet, carrying whatever was typed. */
  onBrowse: (transaction: Transaction, query: string) => void;
  /** Move focus to the previous/next row's category cell. */
  onNavigate: (transaction: Transaction, direction: -1 | 1) => void;
}

interface Session {
  id: string;
  /** The payment when the session opened (shown if its row has left the list meanwhile). */
  transaction: Transaction;
  el: HTMLButtonElement;
  /** The key that opened it, already typed into the search. */
  initialKey: string | null;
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

  return sessions.map((session) => {
    const t = transactions.find((x) => x.id === session.id) ?? session.transaction;
    return (
      <PickerSession
        key={session.id}
        ref={(h) => {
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
  });
}

interface SessionHandle {
  toggle: (el: HTMLButtonElement) => void;
  type: (el: HTMLButtonElement, key: string) => void;
}

/** One row's picker. Mounted open; Enter saves the highlighted result. */
function PickerSession({
  ref,
  session,
  transaction,
  contentId,
  catalog,
  onOpenChange,
  onRowClick,
  onSave,
  onBrowse,
  onCreateCategory,
  onNavigate,
}: PickerCallbacks & {
  ref?: Ref<SessionHandle>;
  session: Session;
  transaction: Transaction;
  contentId: string;
  /** Already limited to categories that fit this payment's direction. */
  catalog: Catalog;
  onOpenChange: (id: string, open: boolean) => void;
}) {
  const suggestion = useMemo(
    () => suggestCategory(transaction.merchantKey, catalog),
    [transaction.merchantKey, catalog],
  );
  /** Opening on a tagged payment expands the current category's group. */
  const expandedFor = (t: Transaction) => {
    const c = t.category;
    const hasKids = c && (catalog.byId.get(c.id)?.node.children.length ?? 0) > 0;
    return c?.group?.id ?? (hasKids ? c.id : null);
  };
  const [open, setOpen] = useState(true);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState(session.initialKey ?? '');
  // The cell the picker belongs to (a reopen may come from a re-rendered cell).
  const anchor = useRef<HTMLButtonElement>(session.el);
  // Set when a save moves focus to the next row, so the popover does not pull it back.
  const handingOffFocus = useRef(false);
  // Radix's rule for a trigger: focus goes back to it on close unless the user interacted
  // outside (a click on the trigger itself counts, and is not a dismissal).
  const interactedOutside = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Accordion: one expanded group at a time, and the row cmdk highlights (controlled so the
  // arrow keys can expand, collapse and jump to a parent).
  const [expanded, setExpanded] = useState<string | null>(() => expandedFor(transaction));
  const [highlight, setHighlight] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const trimmed = query.trim().replace(/\s+/g, ' ');
  const current = transaction.category;

  const results = useMemo(
    () => searchCategories(catalog.flat, trimmed).slice(0, MAX_RESULTS),
    [catalog.flat, trimmed],
  );
  const recent = useMemo(
    () =>
      catalog.recent
        .map((id) => catalog.byId.get(id))
        .filter((f): f is FlatCategory => f !== undefined && f.node.id !== suggestion?.node.id),
    [catalog, suggestion],
  );
  const canCreate = trimmed !== '' && !hasExactName(catalog.flat, trimmed);

  function expandCurrent() {
    setExpanded(expandedFor(transaction));
    setHighlight('');
  }

  // Scroll the current selection into view once the popover has rendered.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      listRef.current?.querySelector('[data-current="true"]')?.scrollIntoView({ block: 'nearest' });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [open]);

  function show(el: HTMLButtonElement) {
    anchor.current = el;
    setOpen(true);
    onOpenChange(session.id, true);
  }

  function close() {
    setOpen(false);
    setCreating(false);
    setQuery('');
    onOpenChange(session.id, false);
  }

  useImperativeHandle(ref, () => ({
    toggle(el) {
      if (open) {
        close();
        return;
      }
      expandCurrent();
      show(el);
    },
    type(el, key) {
      // Fast typists can land a second key on the cell before focus reaches the input.
      if (open) {
        setQuery((q) => q + key);
        return;
      }
      setQuery(key);
      setCreating(false);
      expandCurrent();
      show(el);
    },
  }));

  function onListKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (trimmed !== '' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const hl = highlight;
    const parentOf = (id: string): string | null => {
      if (id.startsWith(ALL_PREFIX)) return id.slice(ALL_PREFIX.length);
      return catalog.byId.get(id)?.group?.id ?? null;
    };
    const isOpenGroup = (id: string) =>
      id === expanded && (catalog.byId.get(id)?.node.children.length ?? 0) > 0;
    if (e.key === 'ArrowRight') {
      const node = catalog.byId.get(hl)?.group ? null : catalog.byId.get(hl)?.node;
      if (node && node.children.length > 0) {
        e.preventDefault();
        setExpanded(node.id);
      }
    } else if (e.key === 'ArrowLeft') {
      const parent = parentOf(hl);
      if (parent) {
        e.preventDefault();
        setHighlight(parent);
      } else if (isOpenGroup(hl)) {
        e.preventDefault();
        setExpanded(null);
      }
    }
  }

  function pick(flat: FlatCategory) {
    handingOffFocus.current = true;
    close();
    if (flat.node.id !== current?.id) onSave(transaction, toRef(flat));
    else onNavigate(transaction, 1);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        id={contentId}
        align="start"
        className={cn(
          'max-h-(--radix-popover-content-available-height) overflow-y-auto p-0',
          creating ? 'w-80' : 'w-80 sm:w-96',
        )}
        onOpenAutoFocus={(e) => {
          // Radix would focus with the text selected, so the next keystroke would replace the
          // character that opened the picker. Put the caret at the end instead.
          e.preventDefault();
          const input = inputRef.current;
          if (input) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length);
          }
        }}
        onClick={(e) => {
          // The row's own click handler, as it ran when the picker sat inside the row.
          if ((e.target as HTMLElement).closest('button, input, a, [role="combobox"]')) return;
          onRowClick(session.id);
        }}
        onInteractOutside={(e) => {
          interactedOutside.current = true;
          // The cell is the trigger: pressing it is not a dismissal (its click toggles).
          if (e.target instanceof Node && anchor.current.contains(e.target)) e.preventDefault();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (handingOffFocus.current) handingOffFocus.current = false;
          else if (!interactedOutside.current) anchor.current.focus();
          interactedOutside.current = false;
        }}
      >
        {creating ? (
          <CreateCategoryForm
            className="p-3"
            catalog={catalog}
            initialName={trimmed}
            onCreate={onCreateCategory}
            onCreated={(node) => {
              handingOffFocus.current = true;
              const parent = node.parentId ? catalog.byId.get(node.parentId)?.node : undefined;
              close();
              onSave(transaction, {
                id: node.id,
                name: node.name,
                icon: node.icon,
                group: parent ? { id: parent.id, name: parent.name, icon: parent.icon } : null,
              });
            }}
            onCancel={() => {
              setCreating(false);
            }}
          />
        ) : (
          <Command
            loop
            shouldFilter={false}
            value={highlight}
            onValueChange={setHighlight}
            onKeyDown={onListKeyDown}
          >
            <CommandInput
              ref={inputRef}
              value={query}
              onValueChange={setQuery}
              placeholder="type a category…"
              aria-label={`category for ${formatVendor(transaction.merchant)}`}
            />
            <CommandList ref={listRef}>
              {trimmed === '' && suggestion && suggestion.node.id !== current?.id && (
                <CommandGroup heading="suggested">
                  <ResultItem
                    value={`suggest:${suggestion.node.id}`}
                    flat={suggestion}
                    onSelect={() => {
                      pick(suggestion);
                    }}
                  />
                </CommandGroup>
              )}
              {trimmed === '' && recent.length > 0 && (
                <CommandGroup heading="recent">
                  {recent.map((f) => (
                    <ResultItem
                      key={f.node.id}
                      value={`recent:${f.node.id}`}
                      flat={f}
                      onSelect={() => {
                        pick(f);
                      }}
                    />
                  ))}
                </CommandGroup>
              )}
              {trimmed === '' ? (
                <CommandGroup heading="categories">
                  {catalog.tree.map((g) => {
                    const flat = catalog.byId.get(g.id) ?? { node: g, group: null, path: g.name };
                    if (g.children.length === 0) {
                      return (
                        <ResultItem
                          key={g.id}
                          value={g.id}
                          flat={flat}
                          current={g.id === current?.id}
                          onSelect={() => {
                            pick(flat);
                          }}
                        />
                      );
                    }
                    const isOpen = expanded === g.id;
                    return (
                      <div key={g.id}>
                        <CommandItem
                          value={g.id}
                          aria-expanded={isOpen}
                          onSelect={() => {
                            setExpanded(isOpen ? null : g.id);
                          }}
                        >
                          <CategoryIcon icon={g.icon} size={16} />
                          <span className="min-w-0 truncate">{g.name}</span>
                          <ChevronRight
                            aria-hidden="true"
                            className={cn(
                              'text-muted-foreground ml-auto size-3.5 shrink-0 transition-transform duration-150 ease-out motion-reduce:transition-none',
                              isOpen && 'rotate-90',
                            )}
                          />
                        </CommandItem>
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              key="children"
                              className="overflow-hidden"
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: reduceMotion ? 0 : 0.15, ease: EASE_OUT }}
                            >
                              <ResultItem
                                value={`${ALL_PREFIX}${g.id}`}
                                flat={flat}
                                label={`All ${g.name}`}
                                current={g.id === current?.id}
                                className="pl-6"
                                onSelect={() => {
                                  pick(flat);
                                }}
                              />
                              {g.children.map((c) => {
                                const cf = catalog.byId.get(c.id) ?? {
                                  node: c,
                                  group: g,
                                  path: c.name,
                                };
                                return (
                                  <ResultItem
                                    key={c.id}
                                    value={c.id}
                                    flat={cf}
                                    label={c.name}
                                    current={c.id === current?.id}
                                    className="pl-6"
                                    onSelect={() => {
                                      pick(cf);
                                    }}
                                  />
                                );
                              })}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </CommandGroup>
              ) : (
                results.length > 0 && (
                  <CommandGroup heading="categories">
                    {results.map((f) => (
                      <ResultItem
                        key={f.node.id}
                        value={f.node.id}
                        flat={f}
                        onSelect={() => {
                          pick(f);
                        }}
                      />
                    ))}
                  </CommandGroup>
                )
              )}

              {canCreate && (
                <CommandGroup>
                  <CommandItem
                    value={CREATE}
                    onSelect={() => {
                      setCreating(true);
                    }}
                    className="font-mono text-xs"
                  >
                    create <span className="text-foreground">“{trimmed}”</span>
                  </CommandItem>
                </CommandGroup>
              )}
              <CommandGroup>
                <CommandItem
                  value={BROWSE}
                  onSelect={() => {
                    handingOffFocus.current = true;
                    const q = trimmed;
                    close();
                    onBrowse(transaction, q);
                  }}
                  className="text-muted-foreground font-mono text-xs"
                >
                  browse all categories
                </CommandItem>
                {current !== null && (
                  <CommandItem
                    value={CLEAR}
                    onSelect={() => {
                      handingOffFocus.current = true;
                      close();
                      onSave(transaction, null);
                    }}
                    className="text-muted-foreground font-mono text-xs"
                  >
                    clear this payment's category
                  </CommandItem>
                )}
              </CommandGroup>
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}

function ResultItem({
  value,
  flat,
  onSelect,
  label,
  current = false,
  className,
}: {
  value: string;
  flat: FlatCategory;
  onSelect: () => void;
  /** Plain label (no breadcrumb), for rows nested under their group. */
  label?: string;
  current?: boolean;
  className?: string;
}) {
  return (
    <CommandItem value={value} onSelect={onSelect} data-current={current} className={className}>
      <CategoryIcon icon={flat.node.icon} size={16} />
      {label ? <span className="min-w-0 truncate">{label}</span> : <CategoryPath flat={flat} />}
      {current && (
        <Check aria-label="current category" className="text-brand ml-auto size-3.5 shrink-0" />
      )}
    </CommandItem>
  );
}
