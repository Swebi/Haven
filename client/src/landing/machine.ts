// The sorting room's geometry, as data, in world units (iso.ts). Tune the machine here: every
// path in the drawing is derived from GEOM, nothing is drawn by hand.
import { arcYZ, bounds, boxFaces, iso, path, rectXY, type P3 } from './iso';

export const GEOM = {
  /** The ground plate under the inbox and belt (a faint dashed outline). It ends short of the
      trays, so their labels sit on bare ground and never cross a line. */
  floor: { x0: -26, x1: 256, y0: -40, y1: 48 },
  /** The conveyor: a long platform; envelopes ride its centre lane. */
  belt: { x0: 0, x1: 250, y0: 0, y1: 40, top: 10, lanes: [5, 35], rollerEvery: 12.5 },
  /** The inbox over the belt's start: a drop slot (with a hinged flap) on top, a mouth at the front. */
  inbox: {
    x0: -6,
    x1: 30,
    y0: -4,
    y1: 44,
    top: 42,
    lid: 4,
    slot: { x0: 8, x1: 22, y0: 10, y1: 30 },
    mouth: { y0: 9, y1: 31, z1: 17, depth: 4 },
  },
  /**
   * The gate: the Haven mark standing on the belt, at the mark's own proportions (legs 1.2 times
   * the radius, the inner arch half the outer). Two parallel planes give the outer arch depth;
   * the inner arch sits on the front plane, in sage.
   */
  arch: { x: 150, depth: 5, cy: 20, outer: { r: 20, legs: 24 }, inner: { r: 10, legs: 22 } },
  /** Three shallow trays past the belt's end, off the floor plate. */
  trays: { cx: 282, dx: 22, dy: 26, h: 5, lip: 2, ys: [-22, 20, 62] },
  /** A flat envelope, centred on its position, standing on z = 0. */
  envelope: { dx: 12, dy: 17, dz: 1.2 },
  /** The lane the envelopes ride (y), and the queue's places (x), first in line nearest the gate. */
  lane: 20,
  slots: [120, 102, 84, 66],
  /** How high a picked-up envelope lifts, and how far apart envelopes stack in a tray. */
  lift: 3.5,
  stack: 1.4,
} as const;

const B = GEOM.belt;
const IN = GEOM.inbox;
const A = GEOM.arch;
const T = GEOM.trays;
const E = GEOM.envelope;

// ---- belt ----------------------------------------------------------------------------------

export const BELT = (() => {
  const faces = boxFaces(B.x0, B.x1, B.y0, B.y1, 0, B.top);
  const lanes = B.lanes.map((y) =>
    path([
      [IN.x1 + 2, y, B.top],
      [B.x1 - 2, y, B.top],
    ]),
  );
  // The belt's edge band along its front face, and the roller ticks under it.
  const band = path([
    [B.x0, B.y1, B.top - 2.5],
    [B.x1, B.y1, B.top - 2.5],
  ]);
  const rollers: string[] = [];
  for (let x = B.rollerEvery / 2; x < B.x1; x += B.rollerEvery) {
    rollers.push(
      path([
        [x, B.y1, 2],
        [x, B.y1, 5.5],
      ]),
    );
  }
  // The end roller, seen on the belt's east face.
  const endRoller = path(arcYZ(B.x1, B.y1 - 5, B.top - 5, 3.2, 0, 360, 24), true);
  return { ...faces, lanes, band, rollers, endRoller };
})();

// ---- inbox ----------------------------------------------------------------------------------

export const INBOX = (() => {
  const s = IN.slot;
  const m = IN.mouth;
  const faces = boxFaces(IN.x0, IN.x1, IN.y0, IN.y1, B.top, IN.top);
  // Holes, drawn with evenodd: the drop slot in the top, the mouth in the east face.
  const top = `${faces.top} ${path(rectXY(s.x0, s.x1, s.y0, s.y1, IN.top), true)}`;
  const east = `${faces.east} ${path(
    [
      [IN.x1, m.y0, B.top],
      [IN.x1, m.y1, B.top],
      [IN.x1, m.y1, m.z1],
      [IN.x1, m.y0, m.z1],
    ],
    true,
  )}`;
  // Seen through the mouth: its ceiling and side, a little way in.
  const inner = path([
    [IN.x1, m.y0, m.z1],
    [IN.x1 - m.depth, m.y0, m.z1],
    [IN.x1 - m.depth, m.y1, m.z1],
    [IN.x1, m.y1, m.z1],
  ]);
  const innerSide = path([
    [IN.x1 - m.depth, m.y0, m.z1],
    [IN.x1 - m.depth, m.y0, B.top],
  ]);
  // The lid seam around the two visible sides.
  const lid = path([
    [IN.x0, IN.y1, IN.top - IN.lid],
    [IN.x1, IN.y1, IN.top - IN.lid],
    [IN.x1, IN.y0, IN.top - IN.lid],
  ]);
  return { top, east, south: faces.south, inner, innerSide, lid };
})();

/** The flap over the drop slot, hinged on its far edge, open by `angle` degrees. */
export function flapPath(angle: number): string {
  const s = IN.slot;
  const a = (angle * Math.PI) / 180;
  const len = s.x1 - s.x0;
  const x = s.x0 + len * Math.cos(a);
  const z = IN.top + 0.2 + len * Math.sin(a);
  return path(
    [
      [s.x0, s.y0, IN.top + 0.2],
      [x, s.y0, z],
      [x, s.y1, z],
      [s.x0, s.y1, IN.top + 0.2],
    ],
    true,
  );
}

// ---- gate -----------------------------------------------------------------------------------

function archLine(x: number, r: number, legs: number): P3[] {
  const base = B.top;
  const cz = base + legs;
  return [[x, A.cy - r, base], ...arcYZ(x, A.cy, cz, r, 180, 0, 48), [x, A.cy + r, base]];
}

export const GATE = (() => {
  const back = A.x;
  const front = A.x + A.depth;
  const o = A.outer;
  const cz = B.top + o.legs;
  // Where the extruded curve turns its edge to the viewer (tangent along the x axis's screen
  // direction): at 135 degrees on a circle in this projection.
  const t = (135 * Math.PI) / 180;
  const ty = A.cy + o.r * Math.cos(t);
  const tz = cz + o.r * Math.sin(t);
  const pairs: [P3, P3][] = [
    [
      [back, A.cy - o.r, B.top],
      [front, A.cy - o.r, B.top],
    ],
    [
      [back, A.cy + o.r, B.top],
      [front, A.cy + o.r, B.top],
    ],
    [
      [back, ty, tz],
      [front, ty, tz],
    ],
  ];
  const connectors = pairs.map((pts) => path(pts));
  // Small plates under the outer legs.
  const feet = [A.cy - o.r, A.cy + o.r].map((y) =>
    path(rectXY(back - 1.5, front + 1.5, y - 2, y + 2, B.top + 0.1), true),
  );
  return {
    back: path(archLine(back, o.r, o.legs)),
    front: path(archLine(front, o.r, o.legs)),
    inner: path(archLine(front, A.inner.r, A.inner.legs)),
    connectors,
    feet,
  };
})();

// ---- trays ----------------------------------------------------------------------------------

export interface TrayShape {
  /** Drawn before the tray's envelopes: the inside floor and the far inner walls. */
  floor: string;
  walls: string[];
  /** Drawn after them: the outer walls, the rim and its inner lip. */
  east: string;
  south: string;
  rim: string;
  lip: string;
  /** Where the tray's envelopes stack (world), and its label anchor (screen): the tray's
      right-hand corner. Its label starts just right of it, where nothing is drawn. */
  centre: { x: number; y: number };
  labelAt: readonly [number, number];
  /** Hit area and focus ring (screen paths). */
  hit: string;
  ring: string;
}

export const TRAY_SHAPES: TrayShape[] = T.ys.map((cy) => {
  const x0 = T.cx - T.dx / 2;
  const x1 = T.cx + T.dx / 2;
  const y0 = cy - T.dy / 2;
  const y1 = cy + T.dy / 2;
  const [ix0, ix1, iy0, iy1] = [x0 + T.lip, x1 - T.lip, y0 + T.lip, y1 - T.lip];
  const faces = boxFaces(x0, x1, y0, y1, 0, T.h);
  return {
    floor: path(rectXY(ix0, ix1, iy0, iy1, 0.4), true),
    walls: [
      path(
        [
          [ix0, iy0, 0.4],
          [ix0, iy1, 0.4],
          [ix0, iy1, T.h],
          [ix0, iy0, T.h],
        ],
        true,
      ),
      path(
        [
          [ix0, iy0, 0.4],
          [ix1, iy0, 0.4],
          [ix1, iy0, T.h],
          [ix0, iy0, T.h],
        ],
        true,
      ),
    ],
    east: faces.east,
    south: faces.south,
    rim: `${faces.top} ${path(rectXY(ix0, ix1, iy0, iy1, T.h), true)}`,
    lip: path(rectXY(ix0 + 0.9, ix1 - 0.9, iy0 + 0.9, iy1 - 0.9, T.h), true),
    centre: { x: T.cx, y: cy },
    labelAt: iso(x1, y0, 0),
    hit: path(rectXY(x0 - 3, x1 + 3, y0 - 3, y1 + 3, T.h / 2), true),
    ring: path(rectXY(x0 - 2.5, x1 + 2.5, y0 - 2.5, y1 + 2.5, T.h / 2), true),
  };
});

/** Where the k-th envelope in a tray rests. */
export function trayRest(tray: number, k: number): P3 {
  const c = TRAY_SHAPES[tray]?.centre ?? { x: T.cx, y: GEOM.lane };
  // A hair of offset per layer, like a real stack.
  return [c.x + (k % 2 === 0 ? 0 : 0.6), c.y + (k % 2 === 0 ? 0 : -0.5), 0.6 + k * GEOM.stack];
}

/** An envelope's queue place. */
export function slotRest(i: number): P3 {
  return [GEOM.slots[i] ?? 48, GEOM.lane, B.top];
}

// ---- envelope (local, centred on its position) --------------------------------------------

export const ENVELOPE = (() => {
  const hx = E.dx / 2;
  const hy = E.dy / 2;
  const faces = boxFaces(-hx, hx, -hy, hy, 0, E.dz);
  // The flap's V on the top face, its point toward the gate, and a small stamp.
  const flap = path([
    [-hx, -hy, E.dz],
    [1, 0, E.dz],
    [-hx, hy, E.dz],
  ]);
  const stamp = path(rectXY(hx - 3.2, hx - 1, -hy + 1, -hy + 3.6, E.dz), true);
  return {
    ...faces,
    flap,
    stamp,
    hit: path(rectXY(-hx - 5, hx + 5, -hy - 5, hy + 5, E.dz / 2), true),
    ring: path(rectXY(-hx - 2.5, hx + 2.5, -hy - 2.5, hy + 2.5, E.dz / 2), true),
  };
})();

// ---- the floor and the viewBox --------------------------------------------------------------

const F = GEOM.floor;
export const FLOOR = path(rectXY(F.x0, F.x1, F.y0, F.y1, 0), true);

/** Label anchors (screen): above the inbox and above the gate. */
export const LABELS = {
  inbox: iso(IN.x0, IN.y0, IN.top + 4),
  gate: iso(A.x + A.depth / 2, A.cy, B.top + A.outer.legs + A.outer.r + 9),
};

/** The drawing's viewBox: everything above, plus room for the labels over the inbox and gate.
    The tray labels run off its right edge into room the stage reserves in px (landing.css). */
export const VIEW = (() => {
  const trays = rectXY(
    T.cx - T.dx / 2,
    T.cx + T.dx / 2,
    Math.min(...T.ys) - T.dy / 2,
    Math.max(...T.ys) + T.dy / 2,
    0,
  );
  const b = bounds([
    ...rectXY(F.x0, F.x1, F.y0, F.y1, 0),
    ...trays,
    [A.x, A.cy, B.top + A.outer.legs + A.outer.r + 16],
    [IN.x0, IN.y0, IN.top + 4 + 16],
  ]);
  const pad = 6;
  return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
})();

/** A tray label's height (11px type, 2px padding), and that plus the least gap between
    neighbours, px. */
const TRAY_LABEL_H = 15;
const TRAY_LABEL_PITCH = TRAY_LABEL_H + 8;
const MID = Math.floor(TRAY_SHAPES.length / 2);
const labelTop = (i: number) => pct(TRAY_SHAPES[i]?.labelAt ?? [0, 0]).top;

/**
 * Each tray label's `top`: beside its tray's right corner, but never closer than
 * TRAY_LABEL_PITCH to its neighbour, whatever the drawing's scale (the trays step down 21
 * viewBox units each, too little once the machine is drawn small). The stack spreads out from
 * the middle tray: labels above it may rise, labels below it may drop. Both directions are
 * clear of the drawing (right of a tray's corner nothing is drawn).
 */
export const TRAY_LABEL_TOPS = TRAY_SHAPES.map((_, i) => {
  if (i === MID) return labelTop(i);
  const [from, to] = i < MID ? [i, MID] : [MID, i];
  const terms = Array.from({ length: to - from + 1 }, (_, k) => {
    const j = from + k;
    const offset = Math.abs(i - j) * TRAY_LABEL_PITCH;
    return `${labelTop(j)} ${i < MID ? '-' : '+'} ${String(offset)}px`;
  });
  return `${i < MID ? 'min' : 'max'}(${terms.join(', ')})`;
});

/**
 * How far the last tray label can hang below the drawing: `px - (1 - at) * height` (landing.css
 * reserves it, so the stack never leaves the stage).
 */
export const TRAY_LABEL_TAIL = {
  at: (((TRAY_SHAPES[MID]?.labelAt[1] ?? 0) - VIEW.y) / VIEW.h).toFixed(4),
  px: (TRAY_SHAPES.length - 1 - MID) * TRAY_LABEL_PITCH + TRAY_LABEL_H / 2,
};

/** A screen point as a percentage of the viewBox, for HTML labels laid over the drawing. */
export function pct([x, y]: readonly [number, number]): { left: string; top: string } {
  return {
    left: `${String(((x - VIEW.x) / VIEW.w) * 100)}%`,
    top: `${String(((y - VIEW.y) / VIEW.h) * 100)}%`,
  };
}
