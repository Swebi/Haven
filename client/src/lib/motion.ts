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

/**
 * The landing's entrance (landing/), in ms from first paint: about 2s, once per page load, never
 * under reduced motion. The ONLY durations allowed past the 320ms ceiling.
 */
export const SCENE = {
  /** The plate: dashed edges draw out from the corners, the corner squares pop, the wordmark. */
  frame: { at: 0, ms: 620 },
  corners: { at: 0, ms: 260 },
  wordmark: { at: 120, ms: 320 },
  /** The machine draws itself in order (stroke-dashoffset); the arch texture fades in behind. */
  belt: { at: 260, ms: 520 },
  inbox: { at: 480, ms: 420 },
  archOuter: { at: 660, ms: 480 },
  archInner: { at: 900, ms: 360 },
  trays: { at: 960, ms: 400, stagger: 70 },
  texture: { at: 300, ms: 900 },
  /** Headline words rise in their masks, line by line; then the eyebrow, subline, the pill and
      the nav controls follow in a short stagger. */
  headline: { at: 620, ms: 520, wordStagger: 60 },
  eyebrow: { at: 1040, ms: 320 },
  subline: { at: 1100, ms: 360 },
  cta: { at: 1180, ms: 320 },
  /** The outline "view demo" pill, a short beat after the primary. */
  ctaDemo: { at: 1280, ms: 320 },
  navControls: { at: 1260, ms: 320 },
  /** The status line under the figure. */
  status: { at: 1400, ms: 320 },
  /** Everything above has settled: the ambient loop (landing/ambient.ts) starts here. */
  done: 1900,
} as const;
