import { TEXTURE_STRINGS } from './demoData';

/** Enough to cover the tallest and widest stage; the arch mask crops the rest. */
const LINES = 48;
const COLUMNS = 160;

/**
 * The stage's texture: fictional payment strings in 11px mono, each line shifted so it reads as
 * texture rather than text, shown only inside a large Haven arch behind the machine (an SVG
 * mask, landing.css). Built once, deterministically (the prerendered page and the live one
 * agree). One text node per copy.
 */
const TEXT = (() => {
  const run = `${TEXTURE_STRINGS.join(' · ')} · `;
  const long = run.repeat(Math.ceil((COLUMNS * 2) / run.length));
  return Array.from({ length: LINES }, (_, i) => {
    const start = (i * 23 + (i % 3) * 7) % run.length;
    return long.slice(start, start + COLUMNS);
  }).join('\n');
})();

/**
 * Two copies: the base at very low contrast, and a sage copy shown only inside a hard-edged
 * circle that follows the pointer (`--reveal-x`, `--reveal-y`, `--reveal-r` on the stage,
 * written by usePointerReveal), and only inside the arch. Touch and reduced motion get the base
 * alone. Decorative.
 */
export function Texture() {
  return (
    <div className="room-texture" aria-hidden="true">
      <pre className="room-texture-base">{TEXT}</pre>
      <pre className="room-texture-reveal">{TEXT}</pre>
    </div>
  );
}
