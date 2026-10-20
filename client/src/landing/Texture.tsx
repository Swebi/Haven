import { SCENE } from '@/lib/motion';
import { TEXTURE_STRINGS } from './demoData';
import { scene } from './scene';

/** Enough to cover the tallest and widest arch; the clip crops the rest. */
const LINES = 64;
const COLUMNS = 140;

/** The Haven mark's outer arch (32x32 mark: 20 wide, 22 tall) as fractions of its box. */
const LEG_TOP = 10 / 22;
const ARCH_CLIP = `M0 1 V${String(LEG_TOP)} A0.5 ${String(LEG_TOP)} 0 0 1 1 ${String(LEG_TOP)} V1 Z`;
/** The same arch in a 20 x 22 box, for the dashed outline (stroked on the clip's edge). */
const ARCH_OUTLINE = 'M0 22 V10 A10 10 0 0 1 20 10 V22';

/**
 * The stage's texture: fictional payment strings in 11px mono, each line shifted so it reads as
 * texture rather than text. Built once, deterministically (the prerendered page and the live one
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
 * A large Haven outer arch standing behind the machine, the stage's full height: the strings
 * show only inside it (a hard-edged SVG clipPath), with a faint dashed outline of the same arch.
 * Outside it the page stays plain. A sage copy shows inside a hard-edged circle that follows the
 * pointer (`--reveal-x`, `--reveal-y`, `--reveal-r` on the stage, written by usePointerReveal),
 * so only inside the arch too. Touch and reduced motion get the base alone. Decorative.
 */
export function Texture() {
  return (
    <div
      className="room-arch"
      style={scene(SCENE.texture.at, SCENE.texture.ms)}
      aria-hidden="true"
    >
      <svg className="room-arch-defs" width="0" height="0">
        <clipPath id="room-arch-clip" clipPathUnits="objectBoundingBox">
          <path d={ARCH_CLIP} />
        </clipPath>
      </svg>
      <div className="room-texture">
        <pre className="room-texture-base">{TEXT}</pre>
        <pre className="room-texture-reveal">{TEXT}</pre>
      </div>
      <svg className="room-arch-outline" viewBox="0 0 20 22" preserveAspectRatio="none">
        <path d={ARCH_OUTLINE} />
      </svg>
    </div>
  );
}
