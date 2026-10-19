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
 * The landing's entrance (landing/), in ms from first paint. It plays once per page load and
 * not at all under reduced motion. The ONLY durations allowed past the 320ms ceiling.
 */
export const SCENE = {
  /** The nav fades in. */
  nav: { at: 0, ms: 320 },
  /** Headline: each line is masked; its words slide up one after another. */
  headline: { at: 80, ms: 520, wordStagger: 60 },
  /** Subline, then the call-to-action pills, a short stagger after the headline. */
  subline: { at: 360, ms: 420 },
  ctas: { at: 440, ms: 420, stagger: 60 },
  /** The stage: the arch draws itself, then the concentric arches fade in. */
  arch: { at: 160, ms: 900 },
  rings: { at: 760, ms: 600 },
  avatar: { at: 420, ms: 420 },
  /** Each demo row: the raw alert subject, a scan sweeping across it, then the parsed row. */
  rows: { at: 560, stagger: 140, fadeMs: 160, scanAt: 60, scanMs: 420, swapMs: 200 },
  /** Desktop only: the card face slides in over the arch's lower-right edge. */
  card: { at: 1180, ms: 520 },
  /** The hint and the rotating line under the rows. */
  footnote: { at: 1400, ms: 220 },
  /** Everything above has settled. */
  done: 1620,
} as const;
