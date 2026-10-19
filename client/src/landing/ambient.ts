// The sorting room's ambient loop. One requestAnimationFrame loop advances a virtual clock
// (stopped while paused, hidden or off screen) and every tween on it; tweens set motion values,
// whose changes write each envelope's SVG transform directly. Nothing re-renders per frame:
// React hears only about depth-layer changes (an envelope enters the inbox, leaves its mouth,
// clears the gate, lands in or leaves a tray) and the tag, status and counter events.
// Envelopes come from a fixed pool and are recycled when a full tray lets its oldest go.
import { motionValue, type MotionValue } from 'motion/react';
import { COPY } from './copy';
import { PREFILLED, QUEUED, SEQUENCE, TRAYS, type Payment } from './demoData';
import { iso, type P3 } from './iso';
import { GEOM, flapPath, slotRest, trayRest } from './machine';

export type Layer = 'hidden' | 'above' | 'inbox' | 'queue' | 'past' | 'top' | `tray${number}`;

export interface SlotView {
  layer: Layer;
  /** Place in its tray's stack (paint order inside the tray). */
  stack: number;
}

/** How many envelopes exist at all: queue (4) + one in flight + trays (3 x 4) + spares. */
export const POOL = 20;
/** Arrivals (and so the whole loop) step this often. */
export const TICK_MS = 2400;
/** A tray holds this many; the next one lets the oldest go. */
export const TRAY_CAP = 4;
/** The gate's tag stays this long (landing.css plays it). */
export const TAG_MS = 1200;

const TOP = GEOM.belt.top;
const INBOX_TOP = GEOM.inbox.top;
const INBOX_FRONT = GEOM.inbox.x1 + GEOM.envelope.dx / 2;
const GATE_X = GEOM.arch.x + GEOM.arch.depth / 2;
const GATE_CLEAR = GEOM.arch.x + GEOM.arch.depth + GEOM.envelope.dx / 2;
const BELT_END = GEOM.belt.x1 - GEOM.envelope.dx / 2;
const DROP: P3 = [(GEOM.inbox.slot.x0 + GEOM.inbox.slot.x1) / 2, GEOM.lane, INBOX_TOP + 34];
const HIDDEN_AT: P3 = [DROP[0], DROP[1], DROP[2] + 40];

// ---- easing ----------------------------------------------------------------------------------
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
const inQuad = (t: number) => t * t;
/** Ease-out with a small settle past the end (no bounce). */
const settle = (t: number) => {
  const c = 0.9;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The composed frame every visit starts from (and all that reduced motion shows). */
export function composedFrame(): { views: SlotView[]; jobs: (Payment | null)[]; at: P3[] } {
  const views: SlotView[] = [];
  const jobs: (Payment | null)[] = [];
  const at: P3[] = [];
  for (let i = 0; i < QUEUED; i++) {
    views.push({ layer: 'queue', stack: 0 });
    jobs.push(SEQUENCE[i] ?? null);
    at.push(slotRest(i));
  }
  PREFILLED.forEach((payments, tray) => {
    payments.forEach((p, k) => {
      views.push({ layer: `tray${String(tray)}` as Layer, stack: k });
      jobs.push(p);
      at.push(trayRest(tray, k));
    });
  });
  while (views.length < POOL) {
    views.push({ layer: 'hidden', stack: 0 });
    jobs.push(null);
    at.push(HIDDEN_AT);
  }
  return { views, jobs, at };
}

interface Slot {
  i: number;
  x: MotionValue<number>;
  y: MotionValue<number>;
  z: MotionValue<number>;
  job: Payment | null;
  /** Its place in SEQUENCE (the first of a pass starts the memory over); null if prefilled. */
  seq: number | null;
  view: SlotView;
  /** Hovered (desktop): its own tweens hold still. */
  held: boolean;
  el: SVGGElement | null;
}

interface Tween {
  slot: Slot | null;
  elapsed: number;
  ms: number;
  step: (u: number) => void;
  done: () => void;
}

export interface AmbientEvents {
  /** Depth layers or stack places changed: re-render the envelope order. */
  layers: (views: SlotView[]) => void;
  /** An envelope passed under the gate. */
  tagged: (e: { tag: string; status: string }) => void;
  /** An envelope landed in a tray. */
  sorted: (count: number) => void;
}

export class Ambient {
  private slots: Slot[];
  private queue: Slot[] = [];
  private trays: Slot[][] = TRAYS.map(() => []);
  private tweens = new Set<Tween>();
  private timers = new Set<{ at: number; done: () => void }>();
  private clock = 0;
  private last = 0;
  private frame = 0;
  private running = false;
  private started = false;
  private disposed = false;
  private next = QUEUED;
  private known = new Set<string>();
  private count = 0;
  private gate: SVGPathElement | null = null;
  readonly flap = motionValue(0);
  private flapEl: SVGPathElement | null = null;
  private offs: (() => void)[] = [];

  constructor(private readonly events: AmbientEvents) {
    const frame = composedFrame();
    this.slots = frame.views.map((view, i) => {
      const [x, y, z] = frame.at[i] ?? HIDDEN_AT;
      const slot: Slot = {
        i,
        x: motionValue(x),
        y: motionValue(y),
        z: motionValue(z),
        job: frame.jobs[i] ?? null,
        seq: i < QUEUED ? i : null,
        view: { ...view },
        held: false,
        el: null,
      };
      for (const mv of [slot.x, slot.y, slot.z])
        this.offs.push(
          mv.on('change', () => {
            this.place(slot);
          }),
        );
      return slot;
    });
    this.queue = this.slots.slice(0, QUEUED);
    let s = QUEUED;
    PREFILLED.forEach((payments, tray) => {
      for (let k = 0; k < payments.length; k++) {
        const slot = this.slots[s++];
        if (slot) this.trays[tray]?.push(slot);
      }
    });
    this.offs.push(
      this.flap.on('change', (a) => {
        this.flapEl?.setAttribute('d', flapPath(a));
      }),
    );
  }

  // ---- wiring ------------------------------------------------------------------------------
  attach(i: number, el: SVGGElement | null) {
    const slot = this.slots[i];
    if (!slot) return;
    slot.el = el;
    this.place(slot);
  }
  attachFlap(el: SVGPathElement | null) {
    this.flapEl = el;
  }
  attachGate(el: SVGPathElement | null) {
    this.gate = el;
  }
  job(i: number): Payment | null {
    return this.slots[i]?.job ?? null;
  }
  /** Where an envelope is now (world), for a hover callout. */
  where(i: number): P3 | null {
    const s = this.slots[i];
    return s ? [s.x.get(), s.y.get(), s.z.get()] : null;
  }
  hold(i: number, held: boolean) {
    const s = this.slots[i];
    if (s) s.held = held;
  }

  private place(slot: Slot) {
    if (!slot.el) return;
    const [sx, sy] = iso(slot.x.get(), slot.y.get(), slot.z.get());
    slot.el.setAttribute('transform', `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
  }

  private setView(slot: Slot, view: Partial<SlotView>) {
    const next = { ...slot.view, ...view };
    if (next.layer === slot.view.layer && next.stack === slot.view.stack) return;
    slot.view = next;
    this.events.layers(this.slots.map((s) => s.view));
  }

  // ---- the clock ---------------------------------------------------------------------------
  /** Runs the loop (from where it stopped) or holds it. */
  setRunning(on: boolean) {
    if (this.disposed || on === this.running) return;
    this.running = on;
    if (on) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
      if (!this.started) {
        this.started = true;
        void this.loop();
      }
    } else cancelAnimationFrame(this.frame);
  }
  private tick = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(64, now - this.last);
    this.last = now;
    this.clock += dt;
    for (const t of this.tweens) {
      if (t.slot?.held) continue;
      t.elapsed = Math.min(t.ms, t.elapsed + dt);
      t.step(t.elapsed / t.ms);
      if (t.elapsed >= t.ms) {
        this.tweens.delete(t);
        t.done();
      }
    }
    for (const w of this.timers) {
      if (w.at <= this.clock) {
        this.timers.delete(w);
        w.done();
      }
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  private wait(ms: number): Promise<void> {
    return new Promise((done) => {
      this.timers.add({ at: this.clock + ms, done });
    });
  }

  private tween(slot: Slot | null, ms: number, step: (u: number) => void): Promise<void> {
    return new Promise((done) => {
      this.tweens.add({ slot, ms, elapsed: 0, step, done });
    });
  }

  /** Moves an envelope to a world point. */
  private glide(slot: Slot, to: P3, ms: number, ease: (t: number) => number) {
    const from: P3 = [slot.x.get(), slot.y.get(), slot.z.get()];
    return this.tween(slot, ms, (u) => {
      const e = ease(u);
      slot.x.set(lerp(from[0], to[0], e));
      slot.y.set(lerp(from[1], to[1], e));
      slot.z.set(lerp(from[2], to[2], e));
    });
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.tweens.clear();
    this.timers.clear();
    for (const off of this.offs) off();
  }

  // ---- the loop ----------------------------------------------------------------------------
  private async loop() {
    while (!this.disposed) {
      const front = this.queue.length >= QUEUED ? this.queue.shift() : undefined;
      await Promise.all([
        this.wait(TICK_MS),
        front ? this.send(front) : Promise.resolve(),
        this.wait(260).then(() => this.advance()),
        this.wait(900).then(() => this.arrive()),
      ]);
    }
  }

  /** A new envelope drops through the inbox slot and joins the back of the queue. */
  private async arrive() {
    const slot = this.slots.find((s) => s.job === null);
    const payment = SEQUENCE[this.next % SEQUENCE.length];
    if (!slot || !payment || this.disposed) return;
    slot.seq = this.next % SEQUENCE.length;
    this.next += 1;
    slot.job = payment;
    const place = this.queue.length;
    this.queue.push(slot);
    slot.x.set(DROP[0]);
    slot.y.set(DROP[1]);
    slot.z.set(DROP[2]);
    this.setView(slot, { layer: 'above', stack: 0 });
    void this.tween(null, 520, (u) => {
      this.flap.set(u < 0.3 ? (u / 0.3) * 68 : u < 0.6 ? 68 : 68 * (1 - (u - 0.6) / 0.4));
    });
    await this.tween(slot, 380, (u) => {
      slot.z.set(lerp(DROP[2], TOP, inQuad(u)));
      if (slot.z.get() < INBOX_TOP) this.setView(slot, { layer: 'inbox' });
    });
    const [qx] = slotRest(place);
    const x0 = slot.x.get();
    await this.tween(slot, 760, (u) => {
      slot.x.set(lerp(x0, qx, settle(u)));
      if (slot.x.get() > INBOX_FRONT) this.setView(slot, { layer: 'queue' });
    });
  }

  /** Everyone in the queue moves up to their place. */
  private async advance() {
    await Promise.all(
      this.queue.map((slot, i) => {
        const [qx] = slotRest(i);
        if (Math.abs(slot.x.get() - qx) < 0.5 || slot.view.layer !== 'queue')
          return Promise.resolve();
        return this.glide(slot, [qx, GEOM.lane, TOP], 560, inOut);
      }),
    );
  }

  /** The front envelope rides under the gate (and is tagged there), then hops into its tray. */
  private async send(slot: Slot) {
    const job = slot.job;
    if (!job) return;
    const tray = job.tray;
    let tagged = false;
    const x0 = slot.x.get();
    await this.tween(slot, 1250, (u) => {
      const x = lerp(x0, BELT_END, inOut(u));
      slot.x.set(x);
      if (!tagged && x >= GATE_X) {
        tagged = true;
        // A new pass of the sequence starts with a clean memory, so first tags happen again.
        if (slot.seq === 0) this.known.clear();
        this.tag(job);
      }
      if (x > GATE_CLEAR) this.setView(slot, { layer: 'past' });
    });

    // A full tray lets its oldest go first, and the rest settle down a place.
    const stack = this.trays[tray] ?? [];
    if (stack.length >= TRAY_CAP) {
      const oldest = stack.shift();
      if (oldest) void this.retire(oldest);
      stack.forEach((s, k) => {
        this.setView(s, { stack: k });
        void this.glide(s, trayRest(tray, k), 420, inOut);
      });
    }
    const k = stack.length;
    stack.push(slot);
    this.setView(slot, { layer: 'top' });
    const from: P3 = [slot.x.get(), slot.y.get(), slot.z.get()];
    const to = trayRest(tray, k);
    await this.tween(slot, 540, (u) => {
      const e = out(u);
      slot.x.set(lerp(from[0], to[0], e));
      slot.y.set(lerp(from[1], to[1], e));
      // The hop: up and over the rim, down onto the stack.
      slot.z.set(lerp(from[2], to[2], u) + Math.sin(Math.PI * u) * 9);
    });
    this.setView(slot, { layer: `tray${String(tray)}` as Layer, stack: k });
    this.count += 1;
    this.events.sorted(this.count);
  }

  /** The oldest envelope in a full tray fades and slides out, back to the pool. */
  private async retire(slot: Slot) {
    const from: P3 = [slot.x.get(), slot.y.get(), slot.z.get()];
    const el = slot.el;
    // Shorter than the newcomer's hop, so a tray never shows more than TRAY_CAP at rest.
    await this.tween(slot, 480, (u) => {
      const e = out(u);
      slot.y.set(from[1] + e * 10);
      slot.x.set(from[0] + e * 3);
      if (el) el.style.opacity = String(1 - e);
    });
    slot.job = null;
    slot.seq = null;
    this.setView(slot, { layer: 'hidden', stack: 0 });
    slot.x.set(HIDDEN_AT[0]);
    slot.y.set(HIDDEN_AT[1]);
    slot.z.set(HIDDEN_AT[2]);
    if (el) el.style.opacity = '';
  }

  /** Tagged under the gate: by hand the first time a vendor shows up, by its rule after. */
  private tag(job: Payment) {
    const auto = this.known.has(job.vendor);
    this.known.add(job.vendor);
    const label = TRAYS[job.tray]?.label ?? '';
    this.events.tagged({
      tag: COPY.tag(job.vendor, label, auto),
      status: COPY.status(job.vendor, label, auto),
    });
    this.gate?.animate(
      [
        { opacity: 0.9, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(1.22)' },
      ],
      { duration: 760, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }
}
