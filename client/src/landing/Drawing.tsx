// The sorting room's static parts, drawn from machine.ts. Hairlines in three inks (strong, dim,
// faint), faces filled with the page colour so nearer parts hide what is behind them (painted
// back to front by SortingRoom). Sage only for the gate's inner arch. All decorative.
import { clsx } from 'clsx';
import type { Ref } from 'react';
import { SCENE } from '@/lib/motion';
import { BELT, FLOOR, GATE, INBOX, TRAY_SHAPES, flapPath } from './machine';
import { scene } from './scene';

type Ink = 'strong' | 'dim' | 'faint' | 'sage';

/** A stroked line that draws itself in the entrance (pathLength 1 for the dash trick). */
function Line({
  d,
  ink,
  dashed,
  className,
}: {
  d: string;
  ink: Ink;
  dashed?: boolean;
  className?: string;
}) {
  return (
    <path
      d={d}
      className={clsx('ln', `ln-${ink}`, dashed ? 'ln-dashed' : 'ln-draw', className)}
      pathLength={dashed ? undefined : 1}
    />
  );
}

/** A face: filled with the page colour (hidden-line removal), outlined. */
function Face({ d, ink, evenodd }: { d: string; ink: Ink; evenodd?: boolean }) {
  return (
    <path
      d={d}
      className={`face ln ln-${ink} ln-draw`}
      pathLength={1}
      fillRule={evenodd ? 'evenodd' : undefined}
    />
  );
}

export function Floor() {
  return (
    <g className="m-part" style={scene(SCENE.belt.at, SCENE.belt.ms)}>
      <Line d={FLOOR} ink="faint" dashed />
    </g>
  );
}

export function Belt() {
  return (
    <g className="m-part" style={scene(SCENE.belt.at, SCENE.belt.ms)}>
      <Face d={BELT.east} ink="strong" />
      <Face d={BELT.south} ink="strong" />
      <Face d={BELT.top} ink="strong" />
      {/* The lanes drift while the loop runs (landing.css), so the belt reads as moving. */}
      {BELT.lanes.map((d, i) => (
        <Line key={i} d={d} ink="faint" dashed className="lane" />
      ))}
      <Line d={BELT.band} ink="dim" />
      {BELT.rollers.map((d, i) => (
        <Line key={i} d={d} ink="faint" />
      ))}
      <Line d={BELT.endRoller} ink="dim" />
    </g>
  );
}

/** What shows through the inbox's mouth: drawn before the envelopes inside it. */
export function InboxInside() {
  return (
    <g className="m-part" style={scene(SCENE.inbox.at, SCENE.inbox.ms)}>
      <Line d={INBOX.inner} ink="faint" />
      <Line d={INBOX.innerSide} ink="faint" />
    </g>
  );
}

export function Inbox({ flapRef }: { flapRef?: Ref<SVGPathElement> }) {
  return (
    <g className="m-part" style={scene(SCENE.inbox.at, SCENE.inbox.ms)}>
      <Face d={INBOX.east} ink="strong" evenodd />
      <Face d={INBOX.south} ink="strong" />
      <Face d={INBOX.top} ink="strong" evenodd />
      <Line d={INBOX.lid} ink="faint" />
      <path ref={flapRef} d={flapPath(0)} className="face ln ln-dim ln-draw" pathLength={1} />
    </g>
  );
}

export function Gate({ pulseRef }: { pulseRef?: Ref<SVGPathElement> }) {
  return (
    <g className="m-part" style={scene(SCENE.archOuter.at, SCENE.archOuter.ms)}>
      {GATE.feet.map((d, i) => (
        <Face key={i} d={d} ink="faint" />
      ))}
      <Line d={GATE.back} ink="dim" />
      {GATE.connectors.map((d, i) => (
        <Line key={i} d={d} ink="dim" />
      ))}
      <Line d={GATE.front} ink="strong" />
      <g className="m-part" style={scene(SCENE.archInner.at, SCENE.archInner.ms)}>
        <Line d={GATE.inner} ink="sage" />
        {/* A copy of the inner arch that swells and fades when an envelope is tagged. */}
        <path ref={pulseRef} d={GATE.inner} className="ln ln-sage gate-pulse" />
      </g>
    </g>
  );
}

export function TrayBack({ index }: { index: number }) {
  const t = TRAY_SHAPES[index];
  if (!t) return null;
  return (
    <g
      className="m-part"
      style={scene(SCENE.trays.at + index * SCENE.trays.stagger, SCENE.trays.ms)}
    >
      <Face d={t.floor} ink="faint" />
      {t.walls.map((d, i) => (
        <Face key={i} d={d} ink="faint" />
      ))}
    </g>
  );
}

export function TrayFront({
  index,
  target,
  hover,
}: {
  index: number;
  target: boolean;
  hover: boolean;
}) {
  const t = TRAY_SHAPES[index];
  if (!t) return null;
  return (
    <g
      className="m-part tray-front"
      data-target={target || undefined}
      data-hover={hover || undefined}
      style={scene(SCENE.trays.at + index * SCENE.trays.stagger, SCENE.trays.ms)}
    >
      <Face d={t.east} ink="dim" />
      <Face d={t.south} ink="dim" />
      <Face d={t.rim} ink="dim" evenodd />
      <Line d={t.lip} ink="faint" />
    </g>
  );
}
