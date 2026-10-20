import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SCENE } from '@/lib/motion';
import { Ambient, POOL, composedFrame, type Layer, type SlotView } from './ambient';
import { COPY } from './copy';
import { TRAYS } from './demoData';
import { Belt, Floor, Gate, Inbox, InboxInside, TrayBack, TrayFront } from './Drawing';
import { useActive, usePointerReveal } from './hooks';
import { iso, type P3 } from './iso';
import {
  ENVELOPE,
  GEOM,
  LABELS,
  TRAY_LABEL_TAIL,
  TRAY_LABEL_TOPS,
  TRAY_SHAPES,
  VIEW,
  pct,
} from './machine';
import { scene } from './scene';
import { Texture } from './Texture';

const VIEWBOX = `${String(VIEW.x)} ${String(VIEW.y)} ${String(VIEW.w)} ${String(VIEW.h)}`;
/** The composed frame: the prerendered page, the loop's start and the reduced-motion picture. */
const FRAME = composedFrame();
const AT = FRAME.at.map((p) => {
  const [x, y] = iso(...p);
  return `translate(${x.toFixed(2)} ${y.toFixed(2)})`;
});
const SLOTS = Array.from({ length: POOL }, (_, i) => i);
const GATE_TAG_X = GEOM.arch.x + GEOM.arch.depth + GEOM.envelope.dx / 2 + 16;

/** A callout: a hairline from a world point up to a left-aligned label. */
function callout(at: P3, rise: number) {
  const a = pct(iso(at[0], at[1], at[2] + rise));
  const b = pct(iso(at[0], at[1], at[2] + GEOM.envelope.dz + 1.5));
  return {
    tag: a,
    leader: {
      left: a.left,
      top: a.top,
      height: `${String(parseFloat(b.top) - parseFloat(a.top))}%`,
    },
  };
}

/**
 * Fig 1, the sorting room: the stage (an arch of texture, the isometric machine and its labels)
 * and its status row. An ambient loop: payments arrive, get tagged under the gate (by hand the
 * first time a vendor shows up, by its rule after) and drop into their trays. Nothing to click;
 * hovering an envelope (desktop) holds it and names it. Decorative for assistive tech, which
 * gets one sentence instead. Nothing here talks to the API.
 */
export function SortingRoom({ play, elapsed }: { play: boolean; elapsed: number }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const active = useActive(stageRef);
  usePointerReveal(stageRef, finePointer && !reduced && active);

  const [views, setViews] = useState<SlotView[]>(FRAME.views);
  const [tag, setTag] = useState<{ text: string; key: number } | null>(null);
  const [status, setStatus] = useState<string>(COPY.statusStill);
  const [count, setCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(false);
  const [hover, setHover] = useState<{ i: number; text: string; at: P3 } | null>(null);

  const engine = useRef<Ambient | null>(null);
  const nodes = useRef(new Map<number, SVGGElement>());
  const flap = useRef<SVGPathElement | null>(null);
  const pulse = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    let tags = 0;
    const a = new Ambient({
      layers: setViews,
      tagged: (e) => {
        setTag({ text: e.tag, key: (tags += 1) });
        setStatus(e.status);
      },
      sorted: setCount,
    });
    engine.current = a;
    for (const [i, el] of nodes.current) a.attach(i, el);
    a.attachFlap(flap.current);
    a.attachGate(pulse.current);
    return () => {
      a.dispose();
      engine.current = null;
    };
  }, []);

  // The loop starts once the entrance has played (its timers start from where the shell got).
  useEffect(() => {
    const id = setTimeout(
      () => {
        setStarted(true);
      },
      play ? Math.max(0, SCENE.done - elapsed) : 300,
    );
    return () => {
      clearTimeout(id);
    };
  }, [play, elapsed]);

  const running = started && !paused && active && !reduced;
  useEffect(() => {
    engine.current?.setRunning(running);
  }, [running]);

  const register = useCallback((i: number, el: SVGGElement | null) => {
    if (el) nodes.current.set(i, el);
    else nodes.current.delete(i);
    engine.current?.attach(i, el);
  }, []);
  // One stable ref callback per pool slot.
  const refFns = useMemo(
    () =>
      SLOTS.map((i) => (el: SVGGElement | null) => {
        register(i, el);
      }),
    [register],
  );

  const canHover = finePointer && !reduced;
  const onEnter = (i: number) => {
    const a = engine.current;
    const job = a?.job(i);
    const at = a?.where(i);
    if (!a || !job || !at) return;
    a.hold(i, true);
    setHover({ i, text: `${job.vendor.toLowerCase()} · ${job.amount}`, at });
  };
  const onLeave = (i: number) => {
    engine.current?.hold(i, false);
    setHover((h) => (h?.i === i ? null : h));
  };

  const inLayer = (layer: Layer) =>
    SLOTS.filter((i) => views[i]?.layer === layer).sort(
      (a, b) => (views[a]?.stack ?? 0) - (views[b]?.stack ?? 0),
    );

  const envelope = (i: number) => (
    <g
      key={`p${String(i)}`}
      ref={refFns[i]}
      className="env"
      data-hidden={views[i]?.layer === 'hidden' || undefined}
      data-layer={views[i]?.layer}
      transform={AT[i]}
      onPointerEnter={
        canHover
          ? () => {
              onEnter(i);
            }
          : undefined
      }
      onPointerLeave={
        canHover
          ? () => {
              onLeave(i);
            }
          : undefined
      }
    >
      <path d={ENVELOPE.hit} className="env-hit" />
      <path d={ENVELOPE.east} className="face ln env-ink" />
      <path d={ENVELOPE.south} className="face ln env-ink" />
      <path d={ENVELOPE.top} className="face ln env-ink" />
      <path d={ENVELOPE.flap} className="ln env-ink-dim" />
      <path d={ENVELOPE.stamp} className="ln ln-faint" />
    </g>
  );

  const gateTag = tag
    ? { ...callout([GATE_TAG_X, GEOM.lane, GEOM.belt.top], 30), text: tag.text, key: tag.key }
    : null;
  const hoverTag = hover
    ? { ...callout(hover.at, 16), text: hover.text, key: `h${String(hover.i)}` }
    : null;

  return (
    <>
      <div
        ref={stageRef}
        className="room-stage"
        // Held by the toggle, a hidden tab or the stage off screen. Not before the loop starts:
        // the entrance (the machine drawing itself, the labels) plays meanwhile.
        data-paused={active && !paused ? undefined : ''}
        data-running={running || undefined}
        data-hover={canHover || undefined}
      >
        <Texture />
        <p className="sr-only">{COPY.description}</p>
        <div
          className="room-machine"
          aria-hidden="true"
          style={
            {
              '--aspect': (VIEW.w / VIEW.h).toFixed(4),
              '--tail-at': TRAY_LABEL_TAIL.at,
              '--tail-px': `${String(TRAY_LABEL_TAIL.px)}px`,
            } as CSSProperties
          }
        >
          <svg className="room-svg" viewBox={VIEWBOX}>
            {/* Back to front. Envelopes sit in the slot of their current depth layer. */}
            <Floor />
            <Belt />
            <InboxInside />
            {inLayer('inbox').map(envelope)}
            <Inbox flapRef={flap} />
            {inLayer('above').map(envelope)}
            {inLayer('queue').map(envelope)}
            <Gate pulseRef={pulse} />
            {inLayer('past').map(envelope)}
            {TRAYS.map((t, i) => [
              <TrayBack key={`${t.label}-back`} index={i} />,
              ...inLayer(`tray${String(i)}` as Layer).map(envelope),
              <TrayFront key={`${t.label}-front`} index={i} target={false} hover={false} />,
            ])}
            {inLayer('top').map(envelope)}
            {inLayer('hidden').map(envelope)}
          </svg>
          <span className="room-label room-enter" style={pct(LABELS.inbox)}>
            {COPY.inbox}
          </span>
          <span className="room-label room-enter" style={pct(LABELS.gate)}>
            {COPY.gate}
          </span>
          {TRAYS.map((t, i) => (
            <span
              key={t.label}
              className="room-label room-label-side room-enter"
              style={{
                left: pct(TRAY_SHAPES[i]?.labelAt ?? [0, 0]).left,
                top: TRAY_LABEL_TOPS[i],
              }}
            >
              {t.label}
            </span>
          ))}
          {gateTag && (
            <span key={gateTag.key} className="room-callout room-callout-gate">
              <span className="room-leader" style={gateTag.leader} />
              <span
                className="room-tag"
                style={
                  {
                    ...gateTag.tag,
                    '--at-x': String(parseFloat(gateTag.tag.left) / 100),
                  } as CSSProperties
                }
              >
                {gateTag.text}
              </span>
            </span>
          )}
          {hoverTag && (
            <span key={hoverTag.key} className="room-callout">
              <span className="room-leader" style={hoverTag.leader} />
              <span className="room-tag" style={hoverTag.tag}>
                {hoverTag.text}
              </span>
            </span>
          )}
        </div>
      </div>

      <div
        className="room-status label-plain landing-enter"
        style={scene(SCENE.status.at, SCENE.status.ms)}
      >
        <p className="room-status-line" aria-hidden="true">
          <span key={status} className="room-status-text">
            {status}
          </span>
        </p>
        <div className="room-count">
          <span aria-hidden="true">
            {COPY.counter}{' '}
            <span className="room-count-n">
              <span key={count} className="count-roll">
                {count}
              </span>
            </span>
          </span>
          {!reduced && (
            <button
              type="button"
              className="room-toggle"
              onClick={() => {
                setPaused((p) => !p);
              }}
            >
              {paused ? COPY.play : COPY.pause}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
