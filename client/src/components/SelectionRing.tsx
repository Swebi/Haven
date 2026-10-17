import { AnimatePresence, motion } from 'motion/react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EASE_OUT } from '@/lib/motion';

/** How long the sage stroke takes to draw along the border. */
const DRAW_SECONDS = 0.22;

/**
 * Selection: the element's OWN 1px border turns sage, drawn along its edge. A 1px stroke laid
 * exactly over that border (inset by half a pixel, so the two coincide): no outer ring, no
 * offset, no second line. `radius` is the border's corner radius minus half a pixel, as an SVG
 * rx: px ("7.5") or a percentage of the width ("4.5%", which tracks a card's cqw radius).
 * Keyboard focus is separate: a 2px offset ring on the element itself.
 */
export function SelectionRing({ show, radius }: { show: boolean; radius: string }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.svg
          key="ring"
          aria-hidden="true"
          className="pointer-events-none absolute top-[0.5px] left-[0.5px] overflow-visible"
          style={{ width: 'calc(100% - 1px)', height: 'calc(100% - 1px)' }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
        >
          <motion.rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            rx={radius}
            fill="none"
            stroke="var(--brand)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: reduced ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: reduced ? 0 : DRAW_SECONDS, ease: EASE_OUT }}
          />
        </motion.svg>
      )}
    </AnimatePresence>
  );
}
