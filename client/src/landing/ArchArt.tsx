import { SCENE } from '@/lib/motion';
import { scene } from './scene';

/** Concentric arches outside the frame, as multiples of the frame's width. */
const RINGS = 5;
const RING_GAP = 0.075;
/** The one dashed ring and the node on it, like the card faces' line art. */
const DASHED_RING = 3;
const NODE_RING = 2;
const NODE_ANGLE = (128 * Math.PI) / 180;

/**
 * The stage's line art, in the arch box's own pixels: the outer arch of the Haven mark scaled
 * up as a 1px frame, and hairline concentric arches around it that run off the viewport (the
 * page crops them). Monochrome, very low contrast, decorative only. Each line shifts with the
 * pointer at its own depth (`--d`, landing.css), the outer ones furthest.
 */
export function ArchArt({ w, h }: { w: number; h: number }) {
  if (w === 0 || h === 0) return null;
  const r = w / 2 - 0.5;
  const cx = w / 2;
  const cy = r + 0.5;
  const arch = (radius: number) =>
    `M ${cx - radius} ${h} V ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy} V ${h}`;
  const gap = Math.max(14, w * RING_GAP);
  const node = r + NODE_RING * gap;

  return (
    <svg
      aria-hidden="true"
      className="landing-art"
      width={w}
      height={h}
      viewBox={`0 0 ${String(w)} ${String(h)}`}
      fill="none"
    >
      {Array.from({ length: RINGS }, (_, i) => {
        const k = i + 1;
        return (
          <path
            key={k}
            className="landing-ring"
            d={arch(r + k * gap)}
            strokeDasharray={k === DASHED_RING ? '3 6' : undefined}
            style={scene(SCENE.rings.at + i * 70, SCENE.rings.ms, {
              '--d': `${String(2 + k * 1.6)}px`,
              '--ring-o': String(1 - i * 0.12),
            })}
          />
        );
      })}
      <circle
        className="landing-ring landing-node"
        cx={cx + node * Math.cos(NODE_ANGLE)}
        cy={cy - node * Math.sin(NODE_ANGLE)}
        r={2.25}
        style={scene(SCENE.rings.at + 3 * 70, SCENE.rings.ms, {
          '--d': `${String(2 + NODE_RING * 1.6)}px`,
          '--ring-o': '1',
        })}
      />
      <path
        className="landing-frame"
        d={arch(r)}
        pathLength={1}
        style={scene(SCENE.arch.at, SCENE.arch.ms, { '--d': '1.5px' })}
      />
    </svg>
  );
}
