// The sorting room's engine. Each envelope's world position is three motion values; their
// changes write the envelope's SVG transform directly (iso.ts), so nothing re-renders per frame.
// React state changes only when an envelope changes depth layer (it crosses the gate, enters
// the inbox or lands in a tray), and for the selection, captions and counter.
import { motionValue, type MotionValue } from 'motion/react';
import type { animate as Animate } from './motionAnimate';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useHydrated } from '@/hooks/useHydrated';
import { SCENE } from '@/lib/motion';
import { COPY } from './copy';
import { ENVELOPES, TRAYS, type Envelope } from './demoData';
import { iso } from './iso';
import { GEOM, flapPath, slotRest, trayRest } from './machine';

/** Paint order slots for an envelope (see SortingRoom's layer list). */
export type Layer = 'above' | 'inbox' | 'queue' | 'lifted' | 'past' | 'top' | `tray${number}`;

export interface EnvState {
  layer: Layer;
  /** Hidden until it drops in (the entrance). */
  hidden: boolean;
  /** In flight or reserved for a flight: not selectable. */
  busy: boolean;
  /** The tray it rests in, and where in the stack. */
  tray: number | null;
  stack: number;
}

interface Pos {
  x: MotionValue<number>;
  y: MotionValue<number>;
  z: MotionValue<number>;
}

const TOP = GEOM.belt.top;
const LIFTED = TOP + GEOM.lift;
/** An envelope is clear of the gate's front plane once its centre passes this x. */
const GATE_CLEAR = GEOM.arch.x + GEOM.arch.depth + GEOM.envelope.dx / 2;
/** It is below the inbox's top once under this z, and out of its mouth past this x. */
const INBOX_TOP = GEOM.inbox.top;
const INBOX_FRONT = GEOM.inbox.x1 + GEOM.envelope.dx / 2;
/** Where the belt hands an envelope to the trays. */
const BELT_END = GEOM.belt.x1 - GEOM.envelope.dx / 2;
/** The drop starts above the inbox's slot. */
const DROP_FROM = [
  (GEOM.inbox.slot.x0 + GEOM.inbox.slot.x1) / 2,
  GEOM.lane,
  INBOX_TOP + 36,
] as const;
/** The tag-once ripple: followers leave this far apart. */
const FOLLOW_MS = 260;
const RETURN_STAGGER_MS = 90;
/** Belt speed, world units per second. */
const BELT_SPEED = 240;
const EASE_OUT = [0.2, 0.8, 0.2, 1] as const;
const EASE_IN_OUT = [0.45, 0, 0.4, 1] as const;
const SPRING = { type: 'spring', stiffness: 300, damping: 26 } as const;

/** motion's animate, fetched once, after first paint (motionAnimate.ts). */
let engine: Promise<typeof Animate> | null = null;
const loadAnimate = () => (engine ??= import('./motionAnimate').then((m) => m.animate));

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function initialEnvs(hidden: boolean): Record<string, EnvState> {
  return Object.fromEntries(
    ENVELOPES.map((e) => [e.id, { layer: 'queue', hidden, busy: false, tray: null, stack: 0 }]),
  );
}

export type Caption =
  { kind: 'start' | 'pick' | 'sorted' | 'done' } | { kind: 'followed'; n: number };

export function captionText(c: Caption): string {
  if (c.kind === 'followed') return COPY.caption.followed(c.n);
  return COPY.caption[c.kind];
}

export function useSortingRoom({
  play,
  elapsed,
  reduced,
}: {
  play: boolean;
  elapsed: number;
  reduced: boolean;
}) {
  const [envs, setEnvs] = useState(() => initialEnvs(play));
  const envsNow = useRef(envs);
  const [selected, setSelectedState] = useState<string | null>(null);
  const selectedNow = useRef<string | null>(null);
  const setSelected = useCallback((id: string | null) => {
    selectedNow.current = id;
    setSelectedState(id);
  }, []);
  const [dragging, setDragging] = useState<string | null>(null);
  const [caption, setCaption] = useState<Caption>({ kind: 'start' });
  const [count, setCount] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  // True once React has taken over the page: the CSS fallback that reveals the envelopes for a
  // page without JS stands down.
  const engine = useHydrated();
  const reducedNow = useRef(reduced);
  useEffect(() => {
    reducedNow.current = reduced;
  }, [reduced]);

  // ---- positions and the direct writes ----------------------------------------------------
  const pos = useMemo<Record<string, Pos>>(
    () =>
      Object.fromEntries(
        ENVELOPES.map((e, i) => {
          const [x, y, z] = slotRest(i);
          return [e.id, { x: motionValue(x), y: motionValue(y), z: motionValue(z) }];
        }),
      ),
    [],
  );
  const nodes = useRef(new Map<string, SVGGElement>());
  const flap = useRef<SVGPathElement | null>(null);
  const flapAngle = useMemo(() => motionValue(0), []);

  const place = useCallback(
    (id: string) => {
      const p = pos[id];
      const el = nodes.current.get(id);
      if (!p || !el) return;
      const [sx, sy] = iso(p.x.get(), p.y.get(), p.z.get());
      el.setAttribute('transform', `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    },
    [pos],
  );
  useEffect(() => {
    const offs = Object.entries(pos).flatMap(([id, p]) =>
      [p.x, p.y, p.z].map((mv) =>
        mv.on('change', () => {
          place(id);
        }),
      ),
    );
    const offFlap = flapAngle.on('change', (a) => {
      flap.current?.setAttribute('d', flapPath(a));
    });
    return () => {
      for (const off of offs) off();
      offFlap();
    };
  }, [pos, place, flapAngle]);

  // One stable ref callback per envelope (a new one each render would detach and reattach).
  const refs = useRef(new Map<string, (el: SVGGElement | null) => void>());
  const register = useCallback(
    (id: string) => {
      let fn = refs.current.get(id);
      if (!fn) {
        fn = (el: SVGGElement | null) => {
          if (el) {
            nodes.current.set(id, el);
            place(id);
          } else nodes.current.delete(id);
        };
        refs.current.set(id, fn);
      }
      return fn;
    },
    [place],
  );

  // ---- state helpers -----------------------------------------------------------------------
  const patch = useCallback((id: string, next: Partial<EnvState>) => {
    const cur = envsNow.current[id];
    if (!cur) return;
    const changed = (Object.keys(next) as (keyof EnvState)[]).some((k) => cur[k] !== next[k]);
    if (!changed) return;
    envsNow.current = { ...envsNow.current, [id]: { ...cur, ...next } };
    setEnvs(envsNow.current);
  }, []);

  const queued = useCallback((id: string) => {
    const e = envsNow.current[id];
    return !!e && e.tray === null && !e.busy && !e.hidden;
  }, []);

  /** Moves a value: animated, or at once under reduced motion. */
  const move = useCallback(
    (
      mv: MotionValue<number>,
      to: number | number[],
      opts: Parameters<typeof Animate>[2] = {},
    ): Promise<void> => {
      if (reducedNow.current) {
        mv.set(Array.isArray(to) ? (to[to.length - 1] ?? mv.get()) : to);
        return Promise.resolve();
      }
      return loadAnimate().then(
        (animate) =>
          new Promise<void>((resolve) => {
            void animate(mv, to as number, opts as never).then(() => {
              resolve();
            });
          }),
      );
    },
    [],
  );

  // ---- entrance: the envelopes drop through the inbox slot ---------------------------------
  useEffect(() => {
    void loadAnimate();
    if (!play) return;
    if (reduced || elapsed > SCENE.drop.at) {
      for (const e of ENVELOPES) patch(e.id, { hidden: false });
      return;
    }
    let cancelled = false;
    const drop = async (id: string, i: number) => {
      const p = pos[id];
      if (!p) return;
      await wait(Math.max(0, SCENE.drop.at + i * SCENE.drop.stagger - elapsed));
      if (cancelled) return;
      p.x.set(DROP_FROM[0]);
      p.y.set(DROP_FROM[1]);
      p.z.set(DROP_FROM[2]);
      patch(id, { hidden: false, layer: 'above', busy: true });
      void move(flapAngle, [0, 70, 70, 0], {
        duration: (SCENE.drop.fallMs + 160) / 1000,
        times: [0, 0.25, 0.6, 1],
      });
      const off = p.z.on('change', (z) => {
        if (z < INBOX_TOP) patch(id, { layer: 'inbox' });
      });
      await move(p.z, TOP, { duration: SCENE.drop.fallMs / 1000, ease: [0.5, 0, 0.9, 0.4] });
      off();
      const offX = p.x.on('change', (x) => {
        if (x > INBOX_FRONT) patch(id, { layer: 'queue' });
      });
      const [sx] = slotRest(i);
      await move(p.x, sx, { type: 'spring', stiffness: 260, damping: 24, velocity: 60 });
      offX();
      patch(id, { layer: 'queue', busy: false });
    };
    ENVELOPES.forEach((e, i) => void drop(e.id, i));
    return () => {
      cancelled = true;
    };
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- selection ---------------------------------------------------------------------------
  const lift = useCallback(
    (id: string, up: boolean) => {
      const p = pos[id];
      if (p) void move(p.z, up ? LIFTED : TOP, { duration: 0.18, ease: EASE_OUT });
    },
    [pos, move],
  );

  const select = useCallback(
    (id: string | null) => {
      const prev = selectedNow.current;
      if (prev && prev !== id && queued(prev)) lift(prev, false);
      if (id && id !== prev) lift(id, true);
      setSelected(id);
      setCaption({ kind: id ? 'pick' : 'start' });
    },
    [lift, queued, setSelected],
  );

  // ---- sorting -----------------------------------------------------------------------------
  const stacks = useRef(TRAYS.map(() => 0));
  const sortOrder = useRef<string[]>([]);

  /** Off the queue, along the belt (under the gate), then a hop into the tray. */
  const fly = useCallback(
    async (id: string, tray: number, k: number, fromHere: boolean) => {
      const p = pos[id];
      if (!p) return;
      patch(id, { busy: true, layer: fromHere ? 'top' : 'lifted' });
      if (!fromHere) {
        if (p.z.get() < LIFTED - 0.1) await move(p.z, LIFTED, { duration: 0.16, ease: EASE_OUT });
        const x0 = p.x.get();
        const dur = Math.max(0.4, (BELT_END - x0) / BELT_SPEED);
        const lowerAt = Math.min(0.9, Math.max(0.1, (GATE_CLEAR + 14 - x0) / (BELT_END - x0)));
        const off = p.x.on('change', (x) => {
          if (x > GATE_CLEAR) patch(id, { layer: 'past' });
        });
        await Promise.all([
          move(p.x, BELT_END, { duration: dur, ease: EASE_IN_OUT }),
          move(p.z, [LIFTED, LIFTED, TOP], { duration: dur, times: [0, lowerAt, 1] }),
        ]);
        off();
        patch(id, { layer: 'top' });
      }
      const [tx, ty, tz] = trayRest(tray, k);
      const z0 = p.z.get();
      await Promise.all([
        move(p.x, tx, { duration: 0.48, ease: EASE_OUT }),
        move(p.y, ty, { duration: 0.48, ease: EASE_OUT }),
        move(p.z, [z0, Math.max(z0, TOP) + 9, tz + 1.2, tz], {
          duration: 0.52,
          times: [0, 0.4, 0.8, 1],
        }),
      ]);
      patch(id, { layer: `tray${tray}` as Layer, tray, stack: k, busy: false });
      sortOrder.current.push(id);
      setCount((c) => c + 1);
    },
    [pos, patch, move],
  );

  const busyGroups = useRef(0);

  /** Sorts one envelope, then every other queued one from the same vendor follows it. */
  const sort = useCallback(
    async (id: string, tray: number, by: 'visitor' | 'autoplay', fromHere = false) => {
      const env = ENVELOPES.find((e) => e.id === id);
      if (!env) return;
      setSelected(null);
      setDropTarget(null);
      const followers = ENVELOPES.filter(
        (e) => e.vendor === env.vendor && e.id !== id && queued(e.id),
      );
      // Reserve every place now, so nothing else can take these envelopes or stack slots.
      const place0 = stacks.current[tray] ?? 0;
      stacks.current[tray] = place0 + 1 + followers.length;
      for (const f of followers) patch(f.id, { busy: true });
      busyGroups.current += 1;
      await fly(id, tray, place0, fromHere);
      await Promise.all(
        followers.map(async (f, j) => {
          await wait(reducedNow.current ? 0 : j * FOLLOW_MS);
          await fly(f.id, tray, place0 + 1 + j, false);
        }),
      );
      busyGroups.current -= 1;
      const done = ENVELOPES.every((e) => envsNow.current[e.id]?.tray !== null);
      const n = followers.length;
      setCaption(done ? { kind: 'done' } : n > 0 ? { kind: 'followed', n } : { kind: 'sorted' });
      if (by === 'visitor') {
        const label = TRAYS[tray]?.label ?? '';
        const message = `${env.vendor} sorted into ${label}${n > 0 ? `, ${String(n)} more followed` : ''}`;
        setAnnouncement('');
        setTimeout(() => {
          setAnnouncement(message);
        }, 60);
      }
    },
    [fly, patch, queued, setSelected],
  );

  /** Everything back to the queue, last sorted first, on a short arc over the machine. */
  const reset = useCallback(async () => {
    setSelected(null);
    setCaption({ kind: 'start' });
    const order = [...sortOrder.current].reverse();
    sortOrder.current = [];
    stacks.current = TRAYS.map(() => 0);
    await Promise.all(
      order.map(async (id, j) => {
        const p = pos[id];
        const i = ENVELOPES.findIndex((e) => e.id === id);
        if (!p || i < 0) return;
        patch(id, { busy: true, layer: 'top' });
        await wait(reducedNow.current ? 0 : j * RETURN_STAGGER_MS);
        const [sx, sy, sz] = slotRest(i);
        const z0 = p.z.get();
        await Promise.all([
          move(p.x, sx, { duration: 0.56, ease: EASE_IN_OUT }),
          move(p.y, sy, { duration: 0.56, ease: EASE_IN_OUT }),
          move(p.z, [z0, 66, sz], { duration: 0.56, times: [0, 0.5, 1], ease: 'easeInOut' }),
        ]);
        patch(id, { layer: 'queue', tray: null, stack: 0, busy: false });
        setCount((c) => Math.max(0, c - 1));
      }),
    );
  }, [pos, patch, move, setSelected]);

  // ---- dragging ----------------------------------------------------------------------------
  /** A pointer drag on an envelope: drop on a tray to sort, anywhere else springs it back. */
  const drag = useRef<{
    id: string;
    pointer: number;
    start: { x: number; y: number };
    toView: DOMMatrix;
    moved: boolean;
    target: number | null;
  } | null>(null);
  // The latest move and up handlers, for the window listeners a drag adds.
  const handlers = useRef<{ move: (e: PointerEvent) => void; up: (e: PointerEvent) => void }>({
    move: () => undefined,
    up: () => undefined,
  });

  const onPointerDown = useCallback(
    (id: string, e: ReactPointerEvent<SVGGElement>) => {
      if (e.button !== 0 || !queued(id)) return;
      const svg = e.currentTarget.ownerSVGElement;
      const ctm = svg?.getScreenCTM();
      if (!ctm) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      // The dragged envelope moves to the top layer, and moving its node drops the capture:
      // the rest of the gesture is followed on the window, for this pointer only.
      const pointer = e.pointerId;
      const move = (ev: PointerEvent) => {
        handlers.current.move(ev);
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== pointer) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        handlers.current.up(ev);
      };
      window.addEventListener('pointermove', move, { passive: true });
      window.addEventListener('pointerup', up, { passive: true });
      window.addEventListener('pointercancel', up, { passive: true });
      drag.current = {
        id,
        pointer: e.pointerId,
        start: { x: e.clientX, y: e.clientY },
        toView: ctm.inverse(),
        moved: false,
        target: null,
      };
    },
    [queued],
  );

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      const d = drag.current;
      if (!d || d.pointer !== e.pointerId) return;
      if (!d.moved) {
        if (Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 5) return;
        d.moved = true;
        const prev = selectedNow.current;
        if (prev && prev !== d.id && queued(prev)) lift(prev, false);
        setSelected(d.id);
        setDragging(d.id);
        setCaption({ kind: 'pick' });
        patch(d.id, { layer: 'top' });
      }
      // Screen -> viewBox (the matrix read on pointerdown) -> the world plane z = LIFTED + 2.
      const m = d.toView;
      const vx = m.a * e.clientX + m.c * e.clientY + m.e;
      const vy = m.b * e.clientX + m.d * e.clientY + m.f;
      const z = LIFTED + 2;
      const u = vx / Math.cos(Math.PI / 6);
      const v = 2 * (vy + z);
      const p = pos[d.id];
      if (!p) return;
      const wx = (u + v) / 2;
      const wy = (v - u) / 2;
      p.x.set(wx);
      p.y.set(wy);
      p.z.set(z);
      const T = GEOM.trays;
      const hit = T.ys.findIndex(
        (cy) => Math.abs(wx - T.cx) < T.dx / 2 + 8 && Math.abs(wy - cy) < T.dy / 2 + 6,
      );
      const target = hit < 0 ? null : hit;
      if (target !== d.target) {
        d.target = target;
        setDropTarget(target);
      }
    },
    [pos, patch, queued, lift, setSelected],
  );

  const onPointerUp = useCallback(
    (e: PointerEvent) => {
      const d = drag.current;
      if (!d || d.pointer !== e.pointerId) return;
      drag.current = null;
      const id = d.id;
      if (!d.moved) {
        select(selectedNow.current === id ? null : id);
        return;
      }
      setDragging(null);
      setDropTarget(null);
      if (d.target !== null) {
        void sort(id, d.target, 'visitor', true);
        return;
      }
      // Back to its place in the queue, on a spring.
      const p = pos[id];
      const i = ENVELOPES.findIndex((x) => x.id === id);
      if (!p || i < 0) return;
      setSelected(null);
      setCaption({ kind: 'start' });
      const [sx, sy, sz] = slotRest(i);
      patch(id, { busy: true });
      void Promise.all([move(p.x, sx, SPRING), move(p.y, sy, SPRING), move(p.z, sz, SPRING)]).then(
        () => {
          patch(id, { layer: 'queue', busy: false });
        },
      );
    },
    [select, sort, pos, patch, move, setSelected],
  );
  useEffect(() => {
    handlers.current = { move: onPointerMove, up: onPointerUp };
  }, [onPointerMove, onPointerUp]);

  return {
    envs,
    selected,
    dragging,
    select,
    sort,
    reset,
    caption,
    count,
    announcement,
    dropTarget,
    engine,
    register,
    flap,
    queued,
    onPointerDown,
  };
}

export type Room = ReturnType<typeof useSortingRoom>;
export type { Envelope };
