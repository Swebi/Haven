import type { CSSProperties } from 'react';

/** Entrance timing for one element, from SCENE (lib/motion.ts), as CSS custom properties. */
export function scene(at: number, ms: number, extra?: Record<string, string>): CSSProperties {
  return { '--at': `${String(at)}ms`, '--ms': `${String(ms)}ms`, ...extra } as CSSProperties;
}

declare global {
  interface Window {
    /** When the prerendered landing in index.html began its entrance (prerender-landing.ts). */
    __havenShellT0?: number;
  }
}

/**
 * How far into the entrance the page already is. The prerendered shell starts the CSS
 * entrance before any JS; React adopts those nodes, so the CSS carries on by itself, and the
 * stage's timers (the avatar's thinking, auto-play's wait) start from here. 0 without a shell
 * (the dev server, or the landing reached from inside the app).
 */
export function entranceElapsed(): number {
  if (typeof window === 'undefined' || window.__havenShellT0 === undefined) return 0;
  const elapsed = performance.now() - window.__havenShellT0;
  // Only the first render takes the shell's place.
  window.__havenShellT0 = undefined;
  return Math.max(0, elapsed);
}
