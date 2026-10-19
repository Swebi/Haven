import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SCENE } from '@/lib/motion';
import { COPY } from './copy';
import { ENVELOPES, TRAYS } from './demoData';
import { Belt, Floor, Gate, Inbox, InboxInside, TrayBack, TrayFront } from './Drawing';
import { useActive, usePointerReveal } from './hooks';
import { iso } from './iso';
import { CORE, ENVELOPE, GEOM, LABELS, TRAY_SHAPES, VIEW, pct, slotRest } from './machine';
import { scene } from './scene';
import { Texture } from './Texture';
import { captionText, useSortingRoom, type Layer, type Room } from './useSortingRoom';

const VIEWBOX = `${String(VIEW.x)} ${String(VIEW.y)} ${String(VIEW.w)} ${String(VIEW.h)}`;
/** Where each envelope is drawn before the engine moves it (the prerendered page uses it). */
const AT_SLOT = ENVELOPES.map((_, i) => {
  const [x, y] = iso(...slotRest(i));
  return `translate(${x.toFixed(2)} ${y.toFixed(2)})`;
});

/** Auto-play, for visitors who don't touch anything: once per visit, after the entrance. */
const AUTOPLAY = { waitMs: 4000, pickMs: 900, holdMs: 6000 } as const;
type AutoStep = 'wait' | 'pick' | 'sorting' | 'hold' | 'done';
let autoplaySpent = false;

/**
 * Fig 1, the sorting room: the stage (texture, the isometric machine, its labels) and the
 * caption row under it. Pick an envelope, then a tray; the vendor's other envelopes follow on
 * their own. Click, drag or keyboard. Nothing here talks to the API.
 */
export function SortingRoom({ play, elapsed }: { play: boolean; elapsed: number }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const active = useActive(stageRef);
  usePointerReveal(stageRef, finePointer && !reduced && active);
  const room = useSortingRoom({ play, elapsed, reduced });
  const trays = useRef<(SVGGElement | null)[]>([]);
  const resetRef = useRef<HTMLButtonElement>(null);
  const [trayFocus, setTrayFocus] = useState(0);

  useAutoplay(room, { play, elapsed, reduced, active });

  const inLayer = (layer: Layer) =>
    ENVELOPES.filter((e) => room.envs[e.id]?.layer === layer).sort(
      (a, b) => (room.envs[a.id]?.stack ?? 0) - (room.envs[b.id]?.stack ?? 0),
    );
  const sel = ENVELOPES.find((e) => e.id === room.selected);
  const selIndex = sel ? ENVELOPES.indexOf(sel) : -1;
  const anyBusy = ENVELOPES.some((e) => room.envs[e.id]?.busy);

  const envNode = (id: string) =>
    stageRef.current?.querySelector<SVGGElement>(`[data-env="${id}"]`) ?? null;

  /** After a keyboard sort, focus the next envelope still in the queue, else reset. */
  const focusNext = () => {
    requestAnimationFrame(() => {
      const next = ENVELOPES.find((e) => room.queued(e.id));
      (next ? envNode(next.id) : resetRef.current)?.focus();
    });
  };

  const sortInto = (tray: number, viaKeyboard: boolean) => {
    if (!room.selected) return;
    void room.sort(room.selected, tray, 'visitor');
    if (viaKeyboard) focusNext();
  };

  const onEnvelopeKey = (id: string, e: KeyboardEvent<SVGGElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!room.queued(id)) return;
    if (room.selected === id) {
      room.select(null);
      return;
    }
    room.select(id);
    requestAnimationFrame(() => trays.current[trayFocus]?.focus());
  };

  const onTrayKey = (i: number, e: KeyboardEvent<SVGGElement>) => {
    const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as const)[
      e.key as 'ArrowRight'
    ] as number | undefined;
    if (step !== undefined) {
      e.preventDefault();
      const next = (i + step + TRAYS.length) % TRAYS.length;
      setTrayFocus(next);
      trays.current[next]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      sortInto(i, true);
    }
  };

  const onStageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || !room.selected) return;
    const id = room.selected;
    room.select(null);
    envNode(id)?.focus();
  };

  const envelope = (e: (typeof ENVELOPES)[number]) => {
    const s = room.envs[e.id];
    const i = ENVELOPES.indexOf(e);
    const sortable = room.queued(e.id);
    const tray = s?.tray ?? null;
    return (
      <g
        key={e.id}
        ref={room.register(e.id)}
        data-env={e.id}
        className="env"
        data-selected={room.selected === e.id || undefined}
        data-hidden={s?.hidden || undefined}
        data-sortable={sortable || undefined}
        transform={AT_SLOT[i]}
        role="button"
        tabIndex={sortable ? 0 : -1}
        aria-pressed={room.selected === e.id}
        aria-label={`${e.vendor}, ${e.amount}, ${
          tray === null ? 'unsorted' : `sorted into ${TRAYS[tray]?.label ?? ''}`
        }`}
        onPointerDown={(ev) => {
          room.onPointerDown(e.id, ev);
        }}
        onKeyDown={(ev) => {
          onEnvelopeKey(e.id, ev);
        }}
      >
        <path d={ENVELOPE.hit} className="env-hit" />
        <path d={ENVELOPE.ring} className="env-ring" />
        <path d={ENVELOPE.east} className="face ln env-ink" />
        <path d={ENVELOPE.south} className="face ln env-ink" />
        <path d={ENVELOPE.top} className="face ln env-ink" />
        <path d={ENVELOPE.flap} className="ln env-ink-dim" />
        <path d={ENVELOPE.stamp} className="ln ln-faint" />
      </g>
    );
  };

  // The picked-up envelope's callout: a tag well above the queue, a hairline down to it.
  const callout = (() => {
    if (!sel || room.dragging === sel.id) return null;
    const x = slotRest(selIndex)[0];
    const from = iso(x, GEOM.lane, GEOM.belt.top + GEOM.lift + GEOM.envelope.dz + 1.5);
    const to = iso(x, GEOM.lane, GEOM.belt.top + GEOM.lift + 30);
    const a = pct(to);
    const b = pct(from);
    return {
      tag: a,
      leader: {
        left: a.left,
        top: a.top,
        height: `${String(parseFloat(b.top) - parseFloat(a.top))}%`,
      },
    };
  })();

  return (
    <>
      <div
        ref={stageRef}
        className="room-stage"
        data-paused={active ? undefined : ''}
        data-engine={room.engine || undefined}
        onKeyDown={onStageKey}
      >
        <Texture />
        <div
          className="room-machine"
          style={
            {
              '--aspect': String(VIEW.w / VIEW.h),
              '--core-l': CORE.left.toFixed(4),
              '--core-w': CORE.width.toFixed(4),
            } as CSSProperties
          }
        >
          <svg className="room-svg" viewBox={VIEWBOX} role="group" aria-label="the sorting room">
            {/* Back to front. Envelopes sit in the slot of their current depth layer. */}
            <g aria-hidden="true">
              <Floor />
              <Belt />
              <InboxInside />
            </g>
            {inLayer('inbox').map(envelope)}
            <g aria-hidden="true">
              <Inbox flapRef={room.flap} />
            </g>
            {inLayer('above').map(envelope)}
            {inLayer('queue').map(envelope)}
            {inLayer('lifted').map(envelope)}
            <g aria-hidden="true">
              <Gate />
            </g>
            {inLayer('past').map(envelope)}
            {TRAYS.map((t, i) => [
              <g key={`${t.id}-back`} aria-hidden="true">
                <TrayBack index={i} />
              </g>,
              ...inLayer(`tray${i}` as Layer).map(envelope),
              <g key={`${t.id}-front`} aria-hidden="true">
                <TrayFront
                  index={i}
                  target={room.selected !== null}
                  hover={room.dropTarget === i}
                />
              </g>,
            ])}
            {inLayer('top').map(envelope)}
            {/* The trays as targets, last: a dragged envelope never hides them. */}
            {TRAYS.map((t, i) => (
              <g
                key={`${t.id}-hit`}
                ref={(el) => {
                  trays.current[i] = el;
                }}
                className="tray-hit"
                data-armed={room.selected !== null || undefined}
                role="button"
                tabIndex={room.selected && i === trayFocus ? 0 : -1}
                aria-disabled={!room.selected}
                aria-label={`${t.label} tray`}
                onClick={() => {
                  sortInto(i, false);
                }}
                onFocus={() => {
                  setTrayFocus(i);
                }}
                onKeyDown={(ev) => {
                  onTrayKey(i, ev);
                }}
              >
                <path d={TRAY_SHAPES[i]?.hit} className="tray-area" />
                <path d={TRAY_SHAPES[i]?.ring} className="tray-ring" />
              </g>
            ))}
          </svg>
          <span className="room-label room-enter" style={pct(LABELS.inbox)} aria-hidden="true">
            {COPY.inbox}
          </span>
          <span className="room-label room-enter" style={pct(LABELS.gate)} aria-hidden="true">
            {COPY.gate}
          </span>
          {TRAYS.map((t, i) => (
            <span
              key={t.id}
              className="room-label room-label-side room-enter"
              style={pct(TRAY_SHAPES[i]?.labelAt ?? [0, 0])}
              aria-hidden="true"
            >
              {t.label}
            </span>
          ))}
          {sel && callout && (
            <span key={sel.id} aria-hidden="true">
              <span className="room-leader" style={callout.leader} />
              <span className="room-tag" style={callout.tag}>
                {sel.vendor.toLowerCase()} · {sel.amount}
              </span>
            </span>
          )}
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {room.announcement}
        </p>
      </div>

      <div
        className="room-caption label-plain landing-enter"
        style={scene(SCENE.caption.at, SCENE.caption.ms)}
      >
        <p className="room-caption-line">
          <span key={captionText(room.caption)} className="room-caption-text">
            {captionText(room.caption)}
          </span>
        </p>
        <p className="room-count">
          <span>
            {COPY.counter}{' '}
            <span className="room-count-n">
              <span key={room.count} className="count-roll">
                {room.count}
              </span>
            </span>{' '}
            / {ENVELOPES.length}
          </span>
          <button
            ref={resetRef}
            type="button"
            className="room-reset"
            disabled={room.count === 0 || anyBusy}
            onClick={() => {
              // The button disables while the envelopes fly home; focus waits for them.
              void room.reset().then(() => {
                // After React has moved the envelopes back into the queue layer.
                requestAnimationFrame(() => envNode(ENVELOPES[0]?.id ?? '')?.focus());
              });
            }}
          >
            {COPY.reset}
          </button>
        </p>
      </div>
    </>
  );
}

/**
 * Auto-play: about 4s after the entrance the machine sorts the first Snack Shack envelope into
 * food & drinks (the other one follows), then resets 6s later. Any pointer or key cancels it
 * for the visit; each wait runs only while the stage is on screen and the tab visible. Never
 * under reduced motion.
 */
function useAutoplay(
  room: Room,
  {
    play,
    elapsed,
    reduced,
    active,
  }: { play: boolean; elapsed: number; reduced: boolean; active: boolean },
) {
  const [step, setStep] = useState<AutoStep>(() => (autoplaySpent ? 'done' : 'wait'));
  const latest = useRef(room);
  useEffect(() => {
    latest.current = room;
  });

  useEffect(() => {
    if (step === 'done') return;
    const cancel = () => {
      autoplaySpent = true;
      if (step === 'pick') latest.current.select(null);
      setStep('done');
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, cancel, { capture: true, passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, cancel, { capture: true });
    };
  }, [step]);

  useEffect(() => {
    if (step === 'done' || step === 'sorting' || reduced || !active) return;
    const first = ENVELOPES[0];
    if (!first) return;
    const food = TRAYS.findIndex((t) => t.id === first.tray);
    let id: ReturnType<typeof setTimeout>;
    if (step === 'wait') {
      id = setTimeout(
        () => {
          if (!latest.current.queued(first.id)) {
            setStep('done');
            return;
          }
          autoplaySpent = true;
          latest.current.select(first.id);
          setStep('pick');
        },
        (play ? Math.max(0, SCENE.done - elapsed) : 0) + AUTOPLAY.waitMs,
      );
    } else if (step === 'pick') {
      id = setTimeout(() => {
        setStep('sorting');
        void latest.current.sort(first.id, food, 'autoplay').then(() => {
          setStep((s) => (s === 'sorting' ? 'hold' : s));
        });
      }, AUTOPLAY.pickMs);
    } else {
      id = setTimeout(() => {
        void latest.current.reset();
        setStep('done');
      }, AUTOPLAY.holdMs);
    }
    return () => {
      clearTimeout(id);
    };
  }, [step, reduced, active, play, elapsed]);
}
