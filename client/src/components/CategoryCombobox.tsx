import { Check, ChevronRight, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { forwardRef, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  hasExactName,
  searchCategories,
  toRef,
  type Catalog,
  type FlatCategory,
} from '@/lib/categories';
import type { CategoryNode, CategoryRef, Transaction } from '@/lib/types';
import { formatVendor } from '@/lib/format';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { CategoryIcon } from './icons/CategoryIcon';
import { CreateCategoryForm, type NewCategoryInput } from './CreateCategoryForm';

interface Props {
  transaction: Transaction;
  /** Already limited to categories that fit this payment's direction. */
  catalog: Catalog;
  suggestion: FlatCategory | null;
  /** null clears the payment's category. */
  onSave: (category: CategoryRef | null) => void;
  /** Open the full sheet, carrying whatever was typed. */
  onBrowse: (query: string) => void;
  onCreateCategory: (input: NewCategoryInput) => Promise<CategoryNode>;
  /** Move focus to the previous/next row's category cell. */
  onNavigate: (direction: -1 | 1) => void;
}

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

/**
 * The category cell. Focus it and start typing (or press Enter) to open; Enter saves the
 * highlighted result. "browse all categories" opens the full sheet; a "create" row opens the
 * mini-form when nothing matches exactly.
 */
export const CategoryCombobox = forwardRef<HTMLButtonElement, Props>(function CategoryCombobox(
  { transaction, catalog, suggestion, onSave, onBrowse, onCreateCategory, onNavigate },
  ref,
) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  // Set when a save moves focus to the next row, so the popover does not pull it back.
  const handingOffFocus = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Accordion: one expanded group at a time, and the row cmdk highlights (controlled so the
  // arrow keys can expand, collapse and jump to a parent).
  const [expanded, setExpanded] = useState<string | null>(null);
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

  /** Opening on a tagged payment expands the current category's group. */
  function expandCurrent() {
    const hasKids = current && (catalog.byId.get(current.id)?.node.children.length ?? 0) > 0;
    setExpanded(current?.group?.id ?? (hasKids ? current.id : null));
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

  function openWith(initial: string) {
    setQuery(initial);
    setCreating(false);
    expandCurrent();
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setCreating(false);
    setQuery('');
  }

  function pick(flat: FlatCategory) {
    handingOffFocus.current = true;
    close();
    if (flat.node.id !== current?.id) onSave(toRef(flat));
    else onNavigate(1);
  }

  function onTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      onNavigate(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onNavigate(-1);
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== ' ') {
      // Typing on a focused cell opens the picker with that character already entered.
      e.preventDefault();
      // Fast typists can land a second key on the cell before focus reaches the input.
      if (open) setQuery((q) => q + e.key);
      else openWith(e.key);
    }
  }

  const tagged = current !== null;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          expandCurrent();
          setOpen(true);
        } else close();
      }}
    >
      <PopoverTrigger asChild>
        <button
          ref={ref}
          type="button"
          onKeyDown={onTriggerKeyDown}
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
                  <span className="text-muted-foreground hidden min-w-0 truncate font-mono text-[11px] lg:inline">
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
          {transaction.taggedBy === 'RULE' && (
            <span
              className="text-muted-foreground font-mono text-[10px] tracking-wide"
              title="tagged automatically from an earlier choice for this vendor"
            >
              auto
            </span>
          )}
          {transaction.taggedBy === 'AI' && (
            <span
              className="text-muted-foreground font-mono text-[10px] tracking-wide"
              title="guessed by ai · enter to keep"
            >
              ai
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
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
        onCloseAutoFocus={(e) => {
          if (handingOffFocus.current) {
            e.preventDefault();
            handingOffFocus.current = false;
          }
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
              onSave({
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
                    onBrowse(q);
                  }}
                  className="text-muted-foreground font-mono text-xs"
                >
                  browse all categories
                </CommandItem>
                {tagged && (
                  <CommandItem
                    value={CLEAR}
                    onSelect={() => {
                      handingOffFocus.current = true;
                      close();
                      onSave(null);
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
});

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
