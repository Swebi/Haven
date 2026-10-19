import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
} from 'react';
import type { IconProps } from '@phosphor-icons/react';
import { CoffeeIcon } from '@phosphor-icons/react/dist/csr/Coffee';
import { CookieIcon } from '@phosphor-icons/react/dist/csr/Cookie';
import { EggIcon } from '@phosphor-icons/react/dist/csr/Egg';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { Plus } from '@/components/icons/lucide';
import { formatAmount } from '@/lib/format';
import { SCENE } from '@/lib/motion';
import { clsx } from 'clsx';
import { DEMO_CATEGORIES, DEMO_ROWS, type DemoCategory, type DemoRow } from './demoData';
import { scene } from './scene';

/**
 * The three category icons the demo offers, by their real keys (iconMap.ts). Imported one by
 * one so the landing does not carry the whole icon map; CategoryGlyph draws them exactly as
 * CategoryIcon does.
 */
const GLYPHS: Record<DemoCategory['icon'], ComponentType<IconProps>> = {
  coffee: CoffeeIcon,
  cookie: CookieIcon,
  egg: EggIcon,
};

/** The chip crossfade (the app's CategoryCell) and the row wash (`.row-wash`, 600ms). */
const SWAP_MS = 200;

export type Source = 'you' | 'auto';
export interface Tag {
  category: DemoCategory;
  source: Source;
}

/** What the stage reacts to: the avatar smiles, and a tag that spread swaps the line. */
export interface TagFeedback {
  spread: boolean;
}

/** Auto-play's hand on the demo: which menu is open and which item it is about to pick. */
export interface Ghost {
  rowId: string;
  highlight: string | null;
}

interface Props {
  /** The entrance plays (scan-to-parsed intro). */
  intro: boolean;
  /** Instant state changes, no ripple delays. */
  reduced: boolean;
  tags: Record<string, Tag | undefined>;
  washes: Record<string, number>;
  ghost: Ghost | null;
  onTag: (rowId: string, category: DemoCategory, by: 'visitor' | 'autoplay') => void;
}

/**
 * The demo's payments, styled like the app's transaction rows: hairline separators, the vendor
 * in the display type, the amount in mono with Indian grouping, the dashed "+" chip. Each chip
 * opens a small menu of three categories (a real menu: arrow keys, Enter, Escape, focus back on
 * the chip).
 */
export function DemoRows({ intro, reduced, tags, washes, ghost, onTag }: Props) {
  const [menu, setMenu] = useState<string | null>(null);
  const chips = useRef(new Map<string, HTMLButtonElement>());
  const menuId = useId();
  const openRow = ghost?.rowId ?? menu;

  const close = useCallback(
    (refocus: boolean) => {
      if (refocus && menu) chips.current.get(menu)?.focus();
      setMenu(null);
    },
    [menu],
  );

  return (
    <ul className="landing-rows" aria-label="demo payments">
      {DEMO_ROWS.map((row, i) => (
        <Row
          key={row.id}
          row={row}
          index={i}
          intro={intro}
          tag={tags[row.id]}
          wash={washes[row.id] ?? 0}
          open={openRow === row.id}
          ghostHighlight={ghost?.rowId === row.id ? ghost.highlight : null}
          focusMenu={menu === row.id}
          menuId={`${menuId}-${row.id}`}
          registerChip={(el) => {
            if (el) chips.current.set(row.id, el);
            else chips.current.delete(row.id);
          }}
          onToggle={() => {
            setMenu((id) => (id === row.id ? null : row.id));
          }}
          onClose={close}
          onPick={(category) => {
            setMenu(null);
            chips.current.get(row.id)?.focus();
            onTag(row.id, category, 'visitor');
          }}
          reduced={reduced}
        />
      ))}
    </ul>
  );
}

function Row({
  row,
  index,
  intro,
  tag,
  wash,
  open,
  ghostHighlight,
  focusMenu,
  menuId,
  registerChip,
  onToggle,
  onClose,
  onPick,
  reduced,
}: {
  row: DemoRow;
  index: number;
  intro: boolean;
  tag: Tag | undefined;
  wash: number;
  open: boolean;
  ghostHighlight: string | null;
  focusMenu: boolean;
  menuId: string;
  registerChip: (el: HTMLButtonElement | null) => void;
  onToggle: () => void;
  onClose: (refocus: boolean) => void;
  onPick: (category: DemoCategory) => void;
  reduced: boolean;
}) {
  const at = SCENE.rows.at + index * SCENE.rows.stagger;
  const swapAt = at + SCENE.rows.scanAt + SCENE.rows.scanMs;
  const label = tag
    ? `category for ${row.vendor}: ${tag.category.name}${tag.source === 'auto' ? ', tagged automatically' : ''}. press enter to change.`
    : `no category for ${row.vendor}, ₹${formatAmount(row.amount)}. press enter to add one.`;

  return (
    <li
      className="txn-row landing-row border-hairline border-b"
      data-index={index}
      data-open={open || undefined}
      style={scene(at, SCENE.rows.fadeMs)}
    >
      {wash > 0 && <span key={wash} className="row-wash" aria-hidden="true" />}
      {intro && (
        <span
          aria-hidden="true"
          className="landing-subject text-muted-foreground font-mono"
          style={scene(swapAt, SCENE.rows.swapMs, {
            '--scan-at': `${String(at + SCENE.rows.scanAt)}ms`,
            '--scan-ms': `${String(SCENE.rows.scanMs)}ms`,
          })}
        >
          <span className="landing-scan" />
          <span className="truncate">{row.subject}</span>
        </span>
      )}
      <span className="landing-parsed" style={scene(swapAt, SCENE.rows.swapMs)}>
        <span className="landing-vendor truncate">{row.vendor}</span>
        <span className="landing-amount font-mono tabular-nums">
          <span className="text-currency">₹</span>
          {formatAmount(row.amount)}
        </span>
        <span className="landing-category relative">
          <button
            ref={registerChip}
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            aria-label={label}
            data-state={open ? 'open' : 'closed'}
            onClick={onToggle}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && !open) {
                e.preventDefault();
                onToggle();
              }
            }}
            className={clsx(
              'group flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full px-2.5 text-left text-sm outline-none',
              'hover:bg-muted focus-visible:ring-ring/50 data-[state=open]:bg-muted focus-visible:ring-[3px]',
            )}
          >
            <ChipSwap tag={tag} reduced={reduced} />
          </button>
          {open && (
            <CategoryMenu
              id={menuId}
              current={tag?.category.id ?? null}
              takeFocus={focusMenu}
              highlight={ghostHighlight}
              onPick={onPick}
              onClose={onClose}
            />
          )}
        </span>
      </span>
    </li>
  );
}

interface Face {
  key: string;
  tag: Tag | undefined;
  out: boolean;
}

/**
 * The category cell's content with the app's crossfade (CategoryCell): the dashed "+" chip
 * morphs into the icon and name (opacity and a 0.96 scale, 200ms), and back on reset. The
 * leaving face is lifted out of the flow so the pill takes its new width at once.
 */
function ChipSwap({ tag, reduced }: { tag: Tag | undefined; reduced: boolean }) {
  const key = tag ? `${tag.category.id}-${tag.source}` : 'none';
  const [faces, setFaces] = useState<Face[]>([{ key, tag, out: false }]);
  const current = faces[faces.length - 1];
  if (current && current.key !== key) {
    setFaces(
      reduced
        ? [{ key, tag, out: false }]
        : [
            { ...current, out: true },
            { key, tag, out: false },
          ],
    );
  }
  useEffect(() => {
    if (!faces.some((f) => f.out)) return;
    const id = setTimeout(() => {
      setFaces((all) => all.filter((f) => !f.out));
    }, SWAP_MS);
    return () => {
      clearTimeout(id);
    };
  }, [faces]);

  return (
    <span className="relative flex min-w-0 items-center">
      {faces.map((f, i) => (
        <span
          key={`${f.key}-${String(i)}`}
          aria-hidden="true"
          className={clsx(
            'flex min-w-0 items-center gap-2',
            f.out ? 'chip-out absolute left-0' : faces.length > 1 && 'chip-in',
          )}
        >
          {f.tag ? (
            <>
              <CategoryGlyph glyph={GLYPHS[f.tag.category.icon]} size={15} />
              <span className="min-w-0 truncate font-mono text-xs">{f.tag.category.name}</span>
              {f.tag.source === 'auto' && (
                <span className="text-muted-foreground font-mono text-[11px]">auto</span>
              )}
            </>
          ) : (
            <span className="add-chip text-muted-foreground border-neutral-dot/60 inline-flex h-6 items-center rounded-full border border-dashed px-1.5 font-mono text-[11px] whitespace-nowrap">
              <Plus aria-hidden="true" className="size-3 shrink-0" strokeWidth={1.5} />
              <span className="add-chip-label">add category</span>
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

/**
 * The three categories, as a menu (the app's category popover, in miniature): opens under the
 * chip (above it when the viewport has no room), arrow keys and Home / End move, Enter or
 * Space picks, Escape closes and returns focus to the chip, a click outside closes it.
 * Auto-play opens it without taking focus and marks the item it is about to pick.
 */
function CategoryMenu({
  id,
  current,
  takeFocus,
  highlight,
  onPick,
  onClose,
}: {
  id: string;
  current: string | null;
  takeFocus: boolean;
  highlight: string | null;
  onPick: (category: DemoCategory) => void;
  onClose: (refocus: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [above, setAbove] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    if (box.bottom > window.innerHeight - 8) setAbove(true);
    if (!takeFocus) return;
    const items = [...el.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    (items.find((b) => b.dataset.current === 'true') ?? items[0])?.focus();
  }, [takeFocus]);

  useEffect(() => {
    if (!takeFocus) return;
    const onDown = (e: PointerEvent) => {
      const el = ref.current;
      const target = e.target as Node;
      // The chip toggles the menu itself.
      if (el && !el.contains(target) && !el.parentElement?.contains(target)) onClose(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('pointerdown', onDown);
    };
  }, [takeFocus, onClose]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = [
      ...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
    ];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const move = (to: number) => {
      e.preventDefault();
      items[(to + items.length) % items.length]?.focus();
    };
    if (e.key === 'ArrowDown') move(i + 1);
    else if (e.key === 'ArrowUp') move(i - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(items.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    } else if (e.key === 'Tab') onClose(false);
  }

  return (
    <div
      ref={ref}
      id={id}
      role="menu"
      aria-label="categories"
      onKeyDown={onKeyDown}
      className={clsx(
        'landing-menu bg-popover text-popover-foreground border-hairline absolute left-0 z-30 w-48 rounded-md border p-1',
        above ? 'bottom-full mb-1 origin-bottom-left' : 'top-full mt-1 origin-top-left',
      )}
    >
      {DEMO_CATEGORIES.map((c) => {
        const selected = c.id === current;
        return (
          <button
            key={c.id}
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-current={selected}
            data-highlight={highlight === c.id || undefined}
            onClick={() => {
              onPick(c);
            }}
            className="hover:bg-accent focus-visible:bg-accent data-[highlight]:bg-accent flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none"
          >
            <CategoryGlyph glyph={GLYPHS[c.icon]} size={16} selected={selected} />
            <span className="min-w-0 truncate">{c.name}</span>
          </button>
        );
      })}
    </div>
  );
}
