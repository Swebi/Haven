// Haven's motion tokens for `motion/react`. The CSS twins (--dur-*, --ease-haven) live in
// index.css. Keep the two in step. Rules and limits are in CLAUDE.md.

/** Seconds. Fast: hover/press and exits. Base: most enters. Slow: page-level moments. */
export const DURATION = { fast: 0.12, base: 0.2, slow: 0.32 } as const;

/** Ease-out for everything that enters. */
export const EASE_OUT = [0.2, 0.8, 0.2, 1] as const;

/** Layout changes (rows collapsing, bars resizing). */
export const SPRING = { type: 'spring', stiffness: 380, damping: 32 } as const;

/** The big total and counters roll to their new value in about this long. */
export const COUNT_SECONDS = 0.6;
