import { AnimatePresence, motion } from 'motion/react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EASE_OUT } from '@/lib/motion';
import { cn } from '@/lib/utils';

/**
 * The sage hairline that draws itself around the selected strip or card (a stroke animation
 * around a rounded rectangle, 3px outside the item). `radius` is an SVG rx: px ("11") or a
 * percentage of the ring's width ("5%"), which tracks a card's cqw corner radius.
 */
export function SelectionRing({ show, radius }: { show: boolean; radius: string }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.svg
          key="ring"
          aria-hidden="true"
          className={cn('pointer-events-none absolute -inset-[3px] overflow-visible')}
          style={{ width: 'calc(100% + 6px)', height: 'calc(100% + 6px)' }}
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
            transition={{ duration: reduced ? 0 : 0.32, ease: EASE_OUT }}
          />
        </motion.svg>
      )}
    </AnimatePresence>
  );
}
