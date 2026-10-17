/**
 * The Haven arches, drawn in a loop while a sync runs, with dots dropping in. All motion is
 * CSS on stroke-dashoffset, transform and opacity (see index.css). With reduced motion the
 * stylesheet attaches nothing, so this is the finished picture: arches drawn, dots settled.
 */
const DOTS = [
  { cx: 8.5, cy: 24.2, delay: 0.2 },
  { cx: 23.5, cy: 24.2, delay: 0.55 },
  { cx: 16, cy: 24.2, delay: 0.9 },
  { cx: 16, cy: 20.8, delay: 1.25 },
] as const;

export function SyncMark({ size = 72, settled = false }: { size?: number; settled?: boolean }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="sync-mark text-brand overflow-visible"
      data-settled={settled || undefined}
      aria-hidden="true"
    >
      <path className="arch arch-outer" pathLength={1} d="M6 26 V14 A10 10 0 0 1 26 14 V26" />
      <path className="arch arch-inner" pathLength={1} d="M11 26 V15 A5 5 0 0 1 21 15 V26" />
      {DOTS.map((d) => (
        <circle
          key={`${d.cx}-${d.cy}`}
          className="dot"
          cx={d.cx}
          cy={d.cy}
          r={1.3}
          fill="currentColor"
          stroke="none"
          style={{ animationDelay: `${d.delay}s` }}
        />
      ))}
    </svg>
  );
}
