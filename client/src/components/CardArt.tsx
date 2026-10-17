// Decorative drawings for CardFace. All aria-hidden, all hairline strokes, no gradients.

/** The card's viewBox: 85.6 x 53.98 mm scaled so the height is 100. */
const W = 158.6;
const H = 100;

/** FNV-1a: a stable 32-bit seed from the account id. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small deterministic PRNG, 0 <= n < 1. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Concentric arches around the Haven mark's arch centre (16, 14), legs running off the card. */
const RADII = [5, 10, 15, 20, 25, 30, 35];
const arch = (r: number) => `M ${16 - r} 70 V 14 A ${r} ${r} 0 0 1 ${16 + r} 14 V 70`;

/**
 * Hairline concentric arches from the Haven mark, scaled up and cropped by the card edges, plus
 * one dashed arc with a small node on it. Scale, offset, rotation, the dashed arc and the
 * node's angle are seeded from the account id, so every card has its own composition.
 */
export function LineArt({
  seed,
  color,
  opacity,
}: {
  seed: string;
  color: string;
  opacity: number;
}) {
  const rand = random(hash(seed));
  const scale = 2.2 + rand() * 1.4;
  const cx = 35 + rand() * 95;
  const cy = 40 + rand() * 45;
  const rotate = -22 + rand() * 44;
  const dashed = (RADII[1 + Math.floor(rand() * 4)] ?? 15) + 2.5;
  const angle = (25 + rand() * 130) * (Math.PI / 180);
  const node = { x: 16 + dashed * Math.cos(angle), y: 14 - dashed * Math.sin(angle) };

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 size-full"
      fill="none"
      stroke={color}
      style={{ opacity }}
    >
      <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale}) translate(-16 -14)`}>
        {RADII.map((r) => (
          <path key={r} d={arch(r)} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        <path
          d={`M ${16 - dashed} 14 A ${dashed} ${dashed} 0 0 1 ${16 + dashed} 14`}
          strokeWidth={1}
          strokeDasharray="2 3"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={node.x} cy={node.y} r={1.5 / scale} fill={color} stroke="none" />
      </g>
    </svg>
  );
}

/** The Haven arches, very large on the right of a credit card, pressed into the surface. */
export function EmbossedMark({ surface }: { surface: string }) {
  // Three stacked copies, shifted in SCREEN pixels (not viewBox units): a light edge 1px
  // up-left, a dark edge 1px down-right, the surface colour on top. Only the two 1px edges
  // show, like a raised mark on metal, at roughly 7% contrast either way.
  const layer = (stroke: string, shift: number, opacity: number) => (
    <svg
      viewBox="0 0 32 32"
      className="absolute inset-0 size-full"
      style={{ transform: `translate(${shift}px, ${shift}px)`, opacity }}
      fill="none"
      stroke={stroke}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 26 V14 A10 10 0 0 1 26 14 V26" />
      <path d="M11 26 V15 A5 5 0 0 1 21 15 V26" />
    </svg>
  );
  return (
    <div aria-hidden="true" className="absolute top-[4cqw] right-[-10cqw] h-[66cqw] w-[66cqw]">
      {layer('var(--card-ink)', -1, 0.08)}
      {layer('var(--card-stripe)', 1, 0.7)}
      {layer(surface, 0, 1)}
    </div>
  );
}

/** An EMV chip in hairlines: the rounded plate and the classic contact-pad lines. */
export function EmvChip() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 30"
      className="h-[9cqw] w-[12cqw]"
      fill="none"
      stroke="var(--card-ink)"
      strokeWidth={1}
      style={{ opacity: 0.35 }}
    >
      <rect x="0.5" y="0.5" width="39" height="29" rx="5" vectorEffect="non-scaling-stroke" />
      <rect x="14" y="8" width="12" height="14" rx="2" vectorEffect="non-scaling-stroke" />
      <path
        d="M0.5 10 H14 M0.5 20 H14 M26 10 H39.5 M26 20 H39.5 M20 0.5 V8 M20 22 V29.5 M14 15 H26"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** The contactless symbol: four arcs opening to the right. */
export function Contactless() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 22"
      className="h-[6.5cqw] w-[4.8cqw]"
      fill="none"
      stroke="var(--card-ink)"
      strokeWidth={1.2}
      strokeLinecap="round"
      style={{ opacity: 0.3 }}
    >
      {[3, 6, 9, 12].map((r) => (
        <path
          key={r}
          d={`M ${2 + r * 0.6} ${11 - r * 0.8} A ${r} ${r} 0 0 1 ${2 + r * 0.6} ${11 + r * 0.8}`}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
