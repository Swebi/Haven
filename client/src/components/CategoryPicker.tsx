import { Check, Search } from '@/components/icons/lucide';
import { AnimatePresence, motion } from 'motion/react';
import { memo, useEffect, useMemo, useState, type KeyboardEvent, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { searchCategories, type Catalog, type FlatCategory } from '@/lib/categories';
import { DURATION, EASE_OUT, SPRING } from '@/lib/motion';
import type { CategoryNode } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CategoryIcon } from './icons/CategoryIcon';

const PLACEHOLDERS = [
  "search 'groceries'",
  "search 'bills'",
  "search 'chai'",
  "search 'rickshaw'",
  "search 'subscriptions'",
  "search 'dhobi'",
];
const ROTATE_MS = 3000;

interface Props {
  catalog: Catalog;
  selectedId: string | null;
  suggestion: FlatCategory | null;
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (id: string) => void;
  /** Enter on a focused item or the search field: select it and confirm. */
  onSelectAndConfirm: (id: string) => void;
  onCreate: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
}

/**
 * The search field, the recent and suggested chips, and the list of groups and standalone
 * categories. One radio group: arrow keys move through every visible item, and the selected
 * item (or the first one) is the single tab stop.
 */
export function CategoryPicker({
  catalog,
  selectedId,
  suggestion,
  query,
  onQueryChange,
  onSelect,
  onSelectAndConfirm,
  onCreate,
  searchRef,
}: Props) {
  const reduced = useReducedMotion();
  const trimmed = query.trim();
  const [focused, setFocused] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);

  // The placeholder rotates every 3s, and stops while the field is focused, has text, or the
  // user asks for less motion.
  useEffect(() => {
    if (focused || query !== '' || reduced) return;
    const id = setInterval(() => {
      setPlaceholderIndex((i) => (i + 1) % PLACEHOLDERS.length);
    }, ROTATE_MS);
    return () => {
      clearInterval(id);
    };
  }, [focused, query, reduced]);

  const matches = useMemo(
    () => (trimmed ? searchCategories(catalog.flat, trimmed) : null),
    [catalog.flat, trimmed],
  );
  const matchIds = useMemo(
    () => (matches ? new Set(matches.map((m) => m.node.id)) : null),
    [matches],
  );

  const visibleRoots = useMemo(
    () =>
      catalog.tree.filter(
        (g) => !matchIds || matchIds.has(g.id) || g.children.some((c) => matchIds.has(c.id)),
      ),
    [catalog.tree, matchIds],
  );
  const order = useMemo(
    () => visibleRoots.flatMap((g) => [g.id, ...g.children.map((c) => c.id)]),
    [visibleRoots],
  );
  const tabStop = selectedId && order.includes(selectedId) ? selectedId : (order[0] ?? null);

  const recent = catalog.recent
    .map((id) => catalog.byId.get(id))
    .filter((f): f is FlatCategory => f !== undefined);

  function focusItem(id: string) {
    document.querySelector<HTMLElement>(`[data-cat-id="${CSS.escape(id)}"]`)?.focus();
  }

  function onListKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-cat-id]');
    const id = target?.dataset.catId;
    if (!id) return;
    const i = order.indexOf(id);
    let next: string | undefined;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight')
      next = order[Math.min(i + 1, order.length - 1)];
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = order[Math.max(i - 1, 0)];
    else if (e.key === 'Home') next = order[0];
    else if (e.key === 'End') next = order[order.length - 1];
    else if (e.key === ' ') {
      e.preventDefault();
      onSelect(id);
      return;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onSelectAndConfirm(id);
      return;
    }
    if (next) {
      e.preventDefault();
      onSelect(next);
      focusItem(next);
    }
  }

  return (
    <div className="space-y-5">
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          aria-hidden="true"
        />
        <input
          ref={searchRef}
          type="text"
          role="searchbox"
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
          }}
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches?.[0]) {
              e.preventDefault();
              onSelectAndConfirm(matches[0].node.id);
            } else if (e.key === 'ArrowDown' && order[0]) {
              e.preventDefault();
              focusItem(tabStop ?? order[0]);
            }
          }}
          aria-label="search categories"
          placeholder="search categories"
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-full border pr-4 pl-10 text-sm outline-none placeholder:text-transparent focus-visible:ring-[3px]"
        />
        {query === '' && (
          <span
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-10 -translate-y-1/2 font-mono text-xs"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={placeholderIndex}
                className="block"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE_OUT }}
              >
                {PLACEHOLDERS[placeholderIndex]}
              </motion.span>
            </AnimatePresence>
          </span>
        )}
      </div>

      {(suggestion || recent.length > 0) && trimmed === '' && (
        <div className="space-y-2">
          <p className="label-mono">{suggestion ? 'suggested · recent' : 'recent'}</p>
          <div className="flex flex-wrap gap-2">
            {suggestion && (
              <Chip
                flat={suggestion}
                suggested
                selected={selectedId === suggestion.node.id}
                onClick={() => {
                  onSelect(suggestion.node.id);
                }}
              />
            )}
            {recent
              .filter((f) => f.node.id !== suggestion?.node.id)
              .map((f) => (
                <Chip
                  key={f.node.id}
                  flat={f}
                  selected={selectedId === f.node.id}
                  onClick={() => {
                    onSelect(f.node.id);
                  }}
                />
              ))}
          </div>
        </div>
      )}

      {visibleRoots.length === 0 ? (
        <div className="space-y-3 py-8 text-center" role="status">
          <p className="type-subheading text-xl">nothing called “{trimmed}”.</p>
          <Button variant="outline" size="sm" onClick={onCreate}>
            create it?
          </Button>
        </div>
      ) : (
        <div
          role="radiogroup"
          aria-label="category"
          onKeyDown={onListKeyDown}
          className="space-y-3"
        >
          <AnimatePresence initial={false}>
            {visibleRoots.map((g) => (
              <motion.div
                key={g.id}
                layout={reduced ? false : 'position'}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: DURATION.base, ease: EASE_OUT } }}
                exit={{ opacity: 0, transition: { duration: DURATION.fast } }}
                transition={{ layout: SPRING }}
              >
                <GroupCard
                  group={g}
                  selectedId={selectedId}
                  tabStop={tabStop}
                  matchIds={matchIds}
                  onSelect={onSelect}
                  reduced={reduced}
                />
              </motion.div>
            ))}
          </AnimatePresence>
          {trimmed !== '' &&
            !matches?.some((m) => m.node.name.toLowerCase() === trimmed.toLowerCase()) && (
              <p className="text-muted-foreground pt-2 font-mono text-xs">
                not what you meant?{' '}
                <button
                  type="button"
                  onClick={onCreate}
                  className="focus-visible:ring-ring/50 rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px]"
                >
                  create “{trimmed}”
                </button>
              </p>
            )}
        </div>
      )}
    </div>
  );
}

function Chip({
  flat,
  selected,
  suggested = false,
  onClick,
}: {
  flat: FlatCategory;
  selected: boolean;
  suggested?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'ease-haven focus-visible:ring-ring/50 flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors duration-120 outline-none focus-visible:ring-[3px]',
        selected ? 'border-brand' : 'border-hairline hover:bg-muted',
      )}
    >
      {suggested && <span className="bg-brand size-1.5 rounded-full" aria-hidden="true" />}
      <CategoryIcon icon={flat.node.icon} size={14} selected={selected} />
      <span className="font-mono">{flat.node.name}</span>
      {suggested && <span className="sr-only">(suggested)</span>}
    </button>
  );
}

function Radio({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'ease-haven grid size-[18px] shrink-0 place-items-center rounded-full border transition-colors duration-120',
        checked ? 'border-brand' : 'border-neutral-dot',
      )}
    >
      <span
        className={cn(
          'bg-brand ease-haven size-2 rounded-full transition-transform duration-200',
          checked ? 'scale-100' : 'scale-0',
        )}
      />
    </span>
  );
}

function GroupCard({
  group,
  selectedId,
  tabStop,
  matchIds,
  onSelect,
  reduced,
}: {
  group: CategoryNode;
  selectedId: string | null;
  tabStop: string | null;
  matchIds: Set<string> | null;
  onSelect: (id: string) => void;
  reduced: boolean;
}) {
  const hasChildren = group.children.length > 0;
  const within = selectedId === group.id || group.children.some((c) => c.id === selectedId);

  return (
    <section
      aria-label={group.name}
      className={cn(
        'border-hairline ease-haven rounded-2xl border transition-colors duration-200',
        within && 'border-brand/60',
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={selectedId === group.id}
        data-cat-id={group.id}
        tabIndex={tabStop === group.id ? 0 : -1}
        onClick={() => {
          onSelect(group.id);
        }}
        className={cn(
          'focus-visible:ring-ring/50 flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left outline-none focus-visible:ring-[3px]',
          !hasChildren && 'hover:bg-muted/60',
        )}
      >
        <Radio checked={selectedId === group.id} />
        <span className="border-hairline grid size-8 shrink-0 place-items-center rounded-full border">
          <CategoryIcon icon={group.icon} size={17} selected={selectedId === group.id} />
        </span>
        <span className="min-w-0">
          <span className="type-subheading block truncate text-base">{group.name}</span>
          <span className="text-muted-foreground block truncate text-sm">{group.description}</span>
        </span>
      </button>

      {hasChildren && (
        <div
          className={cn(
            'flex snap-x snap-mandatory [scrollbar-width:none] gap-1 overflow-x-auto px-3 pt-1 pb-3 [&::-webkit-scrollbar]:hidden',
            'md:grid md:grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] md:gap-y-2 md:overflow-visible',
            // soft right edge on narrow screens, where the row scrolls
            '[mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] md:[mask-image:none]',
          )}
        >
          {group.children.map((c) => (
            <SubItem
              key={c.id}
              node={c}
              selected={selectedId === c.id}
              tabbable={tabStop === c.id}
              dimmed={matchIds !== null && !matchIds.has(c.id)}
              onSelect={onSelect}
              reduced={reduced}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * One subcategory tile. Memoized (a selection re-renders the two tiles it changes), and the
 * selection ring and check badge are only mounted once the tile has been selected: until then
 * they are invisible (pathLength 0, opacity 0), so a tile that was never picked draws exactly
 * the same without them. Once mounted they stay, so deselecting animates back as before.
 */
const SubItem = memo(function SubItem({
  node,
  selected,
  tabbable,
  dimmed,
  onSelect,
  reduced,
}: {
  node: CategoryNode;
  selected: boolean;
  tabbable: boolean;
  dimmed: boolean;
  onSelect: (id: string) => void;
  reduced: boolean;
}) {
  const transition = { duration: reduced ? 0 : DURATION.base, ease: EASE_OUT };
  const [armed, setArmed] = useState(selected);
  // Selected when the sheet opened: the ring is simply there (the old initial={false}).
  const [armedAtMount] = useState(selected);
  if (selected && !armed) setArmed(true);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      data-cat-id={node.id}
      tabIndex={tabbable ? 0 : -1}
      onClick={() => {
        onSelect(node.id);
      }}
      className={cn(
        'ease-haven focus-visible:ring-ring/50 flex w-[5.25rem] shrink-0 snap-start flex-col items-center gap-1.5 rounded-xl px-1 py-1.5 transition-opacity duration-200 outline-none focus-visible:ring-[3px] md:w-auto',
        dimmed && 'opacity-35',
      )}
    >
      <span className="border-hairline relative grid size-11 place-items-center rounded-full border">
        <CategoryIcon icon={node.icon} size={20} selected={selected} />
        <svg
          viewBox="0 0 44 44"
          className="pointer-events-none absolute -inset-px size-[calc(100%+2px)] -rotate-90"
          aria-hidden="true"
        >
          {armed && (
            // Its own presence context: the group list above is an AnimatePresence with
            // initial={false}, which would make a ring mounted later skip its draw-in.
            <AnimatePresence>
              <motion.circle
                cx="22"
                cy="22"
                r="21.25"
                fill="none"
                stroke="var(--brand)"
                strokeWidth="1.5"
                strokeLinecap="round"
                // Armed by a later pick: it starts from the resting state the old always-mounted
                // ring sat in (pathLength 0, opacity 0) and draws in with the same transition.
                initial={armedAtMount ? false : { pathLength: 0, opacity: 0 }}
                animate={{ pathLength: selected ? 1 : 0, opacity: selected ? 1 : 0 }}
                transition={transition}
              />
            </AnimatePresence>
          )}
        </svg>
        {armed && (
          <AnimatePresence>
            {selected && (
              <motion.span
                className="bg-brand text-brand-foreground absolute -top-0.5 -right-0.5 grid size-4 place-items-center rounded-full"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={transition}
              >
                <Check className="size-2.5" strokeWidth={2.5} aria-hidden="true" />
              </motion.span>
            )}
          </AnimatePresence>
        )}
      </span>
      <span className="text-muted-foreground max-w-full truncate font-mono text-[11px] lowercase">
        {node.name}
      </span>
    </button>
  );
});
