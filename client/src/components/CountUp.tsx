import { animate, motion, useMotionValue } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { formatAmount } from '@/lib/format';
import { COUNT_SECONDS, EASE_OUT } from '@/lib/motion';

/** An integer that rolls to its new value. Under reduced motion it just changes. */
export function CountUp({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const text = useMotionValue(String(value));
  const shown = useRef(value);

  useEffect(() => {
    if (reduced) {
      shown.current = value;
      text.set(String(value));
      return;
    }
    const controls = animate(shown.current, value, {
      duration: COUNT_SECONDS,
      ease: EASE_OUT,
      onUpdate: (v) => {
        shown.current = v;
        text.set(String(Math.round(v)));
      },
      onComplete: () => {
        text.set(String(value));
      },
    });
    return () => {
      controls.stop();
    };
  }, [value, reduced, text]);

  return <motion.span className="tabular-nums">{text}</motion.span>;
}

/**
 * An amount that rolls to its new value (the big total, the overview line). Money is a string
 * everywhere else; here the in-between frames of the roll are computed from a float for
 * display only, and the settled value is always the exact string from the API. Screen readers
 * get the exact string, not the frames. With `rollIn` off, the first value shows as is and
 * only later changes roll.
 */
export function AmountCountUp({ amount, rollIn = true }: { amount: string; rollIn?: boolean }) {
  const reduced = useReducedMotion();
  const exact = formatAmount(amount);
  const startsAtZero = rollIn && !reduced;
  const text = useMotionValue(startsAtZero ? formatAmount('0') : exact);
  const shown = useRef(startsAtZero ? 0 : Number(amount));

  useEffect(() => {
    const target = Number(amount);
    if (reduced) {
      shown.current = target;
      text.set(formatAmount(amount));
      return;
    }
    const controls = animate(shown.current, target, {
      duration: COUNT_SECONDS,
      ease: EASE_OUT,
      onUpdate: (v) => {
        shown.current = v;
        text.set(formatAmount(v.toFixed(2)));
      },
      onComplete: () => {
        shown.current = target;
        text.set(formatAmount(amount));
      },
    });
    return () => {
      controls.stop();
    };
  }, [amount, reduced, text]);

  return (
    <>
      <span className="sr-only">{exact}</span>
      <motion.span aria-hidden="true">{text}</motion.span>
    </>
  );
}
