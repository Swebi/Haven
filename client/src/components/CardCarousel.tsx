import { motion } from 'motion/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SPRING } from '@/lib/motion';
import type { Account } from '@/lib/types';
import { cn } from '@/lib/utils';
import type { RadioProps } from './AccountStrip';
import { CardFace } from './CardFace';

/** Without `scrollend`, a scroll counts as settled after this long without scroll events. */
const SETTLE_MS = 140;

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

/**
 * Credit and debit cards in a row that scrolls sideways with native momentum and snaps each
 * card to the centre; the next card peeks in from the edge. The centred card is "active" (full
 * size); the rest sit smaller and dimmer. A swipe commits its card as the selection once the
 * scroll settles. Selecting a card any other way (click, keyboard) scrolls it to the centre.
 */
export function CardCarousel({
  cards,
  selectedId,
  onSelect,
  radioFor,
  onRename,
}: {
  cards: Account[];
  selectedId: string | null;
  onSelect: (id: string) => void;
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
  // Set by the user's own pointer, wheel, touch or key input in the row. Only those scrolls
  // commit a selection; the row's own centring scrolls never do.
  const userGesture = useRef(false);
  const placed = useRef(false);

  const settle = useEffectEvent(() => {
    const i = centredIndex(scroller.current);
    setActive(i);
    if (!userGesture.current) return;
    userGesture.current = false;
    const id = cards[i]?.id;
    if (id && id !== selectedId) onSelect(id);
  });

  // `scrollend` where the browser has it, a debounce on `scroll` where it does not.
  useEffect(() => {
    const s = scroller.current;
    if (!s) return;
    const native = 'onscrollend' in window;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      // The emphasis follows the scroll live; the selection waits for the settle.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setActive(centredIndex(s));
      });
      if (!native) {
        clearTimeout(timer);
        timer = setTimeout(settle, SETTLE_MS);
      }
    };
    const onSettle = () => {
      settle();
    };
    const onGesture = () => {
      userGesture.current = true;
    };
    s.addEventListener('scroll', onScroll, { passive: true });
    if (native) s.addEventListener('scrollend', onSettle);
    for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const) {
      s.addEventListener(type, onGesture, { passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      s.removeEventListener('scroll', onScroll);
      s.removeEventListener('scrollend', onSettle);
      for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const) {
        s.removeEventListener(type, onGesture);
      }
    };
  }, []);

  // A card selected by click, keyboard or URL slides to the centre (placed at once on mount).
  const selectedIndex = cards.findIndex((c) => c.id === selectedId);
  useEffect(() => {
    const s = scroller.current;
    const el = slotsOf(s)[selectedIndex];
    if (!s || !el) return;
    const target = Math.min(
      Math.max(0, el.offsetLeft + el.offsetWidth / 2 - s.clientWidth / 2),
      s.scrollWidth - s.clientWidth,
    );
    if (Math.abs(target - s.scrollLeft) >= 1) {
      s.scrollTo({ left: target, behavior: placed.current && !reduced ? 'smooth' : 'instant' });
    }
    placed.current = true;
  }, [selectedIndex, reduced]);

  return (
    <div>
      <div
        ref={scroller}
        className="relative flex snap-x snap-mandatory [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain py-3 [&::-webkit-scrollbar]:hidden"
      >
        {/* Spacers let the first and last card reach the centre. */}
        <span aria-hidden="true" className="w-[11%] shrink-0" />
        {cards.map((a, i) => (
          <div
            key={a.id}
            data-card-slot=""
            className={cn(
              'ease-haven w-[78%] shrink-0 snap-center transition-[transform,opacity] duration-[var(--dur-base)]',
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
        <span aria-hidden="true" className="w-[11%] shrink-0" />
      </div>

      {cards.length > 1 && (
        <div aria-hidden="true" className="flex h-3 items-center justify-center gap-1.5">
          {cards.map((a, i) => (
            <motion.span
              key={a.id}
              layout={!reduced}
              transition={SPRING}
              className={cn(
                'block h-1.5 rounded-full',
                i === active ? 'ring-brand w-4 ring-1' : 'bg-neutral-dot w-1.5',
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
