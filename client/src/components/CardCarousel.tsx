import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SPRING } from '@/lib/motion';
import type { Account } from '@/lib/types';
import { cn } from '@/lib/utils';
import type { RadioProps } from './AccountStrip';
import { CardFace } from './CardFace';

/** The card slots of a carousel row, in order. */
function slotsOf(row: HTMLElement | null): HTMLElement[] {
  return Array.from(row?.querySelectorAll<HTMLElement>('[data-card-slot]') ?? []);
}

/** Index of the card whose centre is nearest the row's centre. */
function centredIndex(row: HTMLElement | null): number {
  if (!row) return 0;
  const middle = row.scrollLeft + row.clientWidth / 2;
  let best = 0;
  let bestDistance = Infinity;
  slotsOf(row).forEach((el, i) => {
    const distance = Math.abs(el.offsetLeft + el.offsetWidth / 2 - middle);
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}

/** Slides the row so card `index` is in view. */
function scrollToCard(row: HTMLElement | null, index: number, behavior: ScrollBehavior) {
  const el = slotsOf(row)[index];
  if (!row || !el) return;
  const target = Math.min(
    Math.max(0, el.offsetLeft + el.offsetWidth / 2 - row.clientWidth / 2),
    row.scrollWidth - row.clientWidth,
  );
  if (Math.abs(target - row.scrollLeft) >= 1) row.scrollTo({ left: target, behavior });
}

/**
 * Credit and debit cards, one full-width card at a time, in a row that scrolls sideways with
 * native momentum and snaps; the pager dots underneath show where you are and slide to a card
 * on click. The card in view is "active"; the others sit smaller and dimmer while swiping. Swiping only browses: it never changes the
 * selection. Clicking a card (or the keyboard) selects it, which also slides it to the centre.
 */
export function CardCarousel({
  cards,
  selectedId,
  radioFor,
  onRename,
}: {
  cards: Account[];
  selectedId: string | null;
  radioFor: (account: Account, index: number) => RadioProps;
  onRename: (id: string, nickname: string | null) => Promise<void>;
}) {
  const reduced = useReducedMotion();
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      cards.findIndex((c) => c.id === selectedId),
    ),
  );
  const placed = useRef(false);

  // The emphasis (which card is active) follows the scroll. Scrolling never selects: only a
  // click on a card, or the keyboard, changes the account scope.
  useEffect(() => {
    const s = scroller.current;
    if (!s) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setActive(centredIndex(s));
      });
    };
    s.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      s.removeEventListener('scroll', onScroll);
    };
  }, []);

  // A card selected by click, keyboard or URL slides to the centre (placed at once on mount).
  const selectedIndex = cards.findIndex((c) => c.id === selectedId);
  useEffect(() => {
    scrollToCard(
      scroller.current,
      selectedIndex,
      placed.current && !reduced ? 'smooth' : 'instant',
    );
    placed.current = true;
  }, [selectedIndex, reduced]);

  return (
    <div>
      {/* One full-width card at a time, aligned with the strips above. A scroller clips both
          axes, so it gets just enough padding for the 4px lift and the focus ring (2px + 2px
          offset), cancelled by equal negative margins: transforms reserve no layout space. */}
      <div
        ref={scroller}
        className="relative -mx-1 -my-2 flex snap-x snap-mandatory [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-1 py-2 [&::-webkit-scrollbar]:hidden"
      >
        {cards.map((a, i) => (
          <div
            key={a.id}
            data-card-slot=""
            className={cn(
              'ease-haven w-full shrink-0 snap-center transition-[transform,opacity] duration-[var(--dur-base)]',
              i !== active && 'scale-[0.94] opacity-60',
            )}
          >
            <CardFace
              account={a}
              selected={a.id === selectedId}
              active={i === active}
              radio={radioFor(a, i)}
              onRename={onRename}
            />
          </div>
        ))}
      </div>

      {cards.length > 1 && (
        // Pager dots: a click slides to that card. Like a swipe, it only browses; selecting
        // is a click on the card. Mouse-only: the keyboard path is the radiogroup's arrows.
        <div aria-hidden="true" className="mt-3 flex h-1.5 items-center justify-center">
          {cards.map((a, i) => (
            <button
              key={a.id}
              type="button"
              tabIndex={-1}
              // A 16px hit area around each 6px dot, without adding to the row's height.
              className="-my-[5px] grid h-4 place-items-center px-[3px]"
              onClick={() => {
                scrollToCard(scroller.current, i, reduced ? 'instant' : 'smooth');
              }}
            >
              <motion.span
                layout={!reduced}
                transition={SPRING}
                className={cn(
                  'block h-1.5 rounded-full',
                  i === active ? 'ring-brand w-4 ring-1' : 'bg-neutral-dot w-1.5',
                )}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
