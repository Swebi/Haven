// One row's inline category picker (search, recent, the group tree, create). Split from
// CategoryCombobox so cmdk and the picker body load as their own chunk, warmed when the page is
// idle (lazy-chunks.ts): rows render without it, and a warm chunk renders without suspending.
import { Check, ChevronRight } from '@/components/icons/lucide';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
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
import { EASE_OUT } from '@/lib/motion';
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

export interface PickerCallbacks {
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

export interface Session {
  id: string;
  /** The payment when the session opened (shown if its row has left the list meanwhile). */
  transaction: Transaction;
  el: HTMLButtonElement;
  /** The key that opened it, already typed into the search. */
  initialKey: string | null;
}

export interface SessionHandle {
  toggle: (el: HTMLButtonElement) => void;
  type: (el: HTMLButtonElement, key: string) => void;
}

/** One row's picker. Mounted open; Enter saves the highlighted result. */
export default function PickerSession({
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
