// The sorting room's projection: 30-degree isometric. World axes: x runs along the belt (screen
// down-right), y across it (screen down-left), z up. Everything in the drawing is built from
// these few helpers, so the geometry stays plain data (machine.ts).

export type P3 = readonly [number, number, number];
export type P2 = readonly [number, number];

const COS30 = Math.cos(Math.PI / 6);

/** World point to screen point (viewBox units). Linear, so a world offset is a screen offset. */
export function iso(x: number, y: number, z: number): P2 {
  return [(x - y) * COS30, (x + y) * 0.5 - z];
}

const r = (n: number) => Math.round(n * 100) / 100;

/** An SVG path through world points; closed for faces. */
export function path(points: readonly P3[], closed = false): string {
  const d = points
    .map((p, i) => {
      const [x, y] = iso(p[0], p[1], p[2]);
      return `${i === 0 ? 'M' : 'L'}${String(r(x))} ${String(r(y))}`;
    })
    .join(' ');
  return closed ? `${d} Z` : d;
}

/** Points along an arc in a plane x = const: centre (cy, cz), from angle a0 to a1 (degrees). */
export function arcYZ(
  x: number,
  cy: number,
  cz: number,
  radius: number,
  a0: number,
  a1: number,
  steps = 40,
): P3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / steps) * Math.PI) / 180;
    return [x, cy + radius * Math.cos(a), cz + radius * Math.sin(a)] as const;
  });
}

/** A rectangle in the plane z = const. */
export function rectXY(x0: number, x1: number, y0: number, y1: number, z: number): P3[] {
  return [
    [x0, y0, z],
    [x1, y0, z],
    [x1, y1, z],
    [x0, y1, z],
  ];
}

/** The three faces of a box the viewer sees (+x, +y, top), as closed paths. */
export function boxFaces(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
): { east: string; south: string; top: string } {
  return {
    east: path(
      [
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x1, y0, z1],
      ],
      true,
    ),
    south: path(
      [
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      true,
    ),
    top: path(rectXY(x0, x1, y0, y1, z1), true),
  };
}

/** Screen bounds of world points. */
export function bounds(points: readonly P3[]): { x: number; y: number; w: number; h: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    const [x, y] = iso(p[0], p[1], p[2]);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
