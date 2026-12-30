import type { Vec3 } from './scene-types';

/** Ear-clipping triangulation of a simple polygon projected on its
 * dominant plane; returns index triples into the polygon. */
export function triangulatePolygon(polygon: Vec3[]): Array<[number, number, number]> {
  if (polygon.length < 3) return [];
  // Newell normal picks the projection plane.
  let normal: Vec3 = [0, 0, 0];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length] as Vec3;
    normal = [
      normal[0] + (p[1] - q[1]) * (p[2] + q[2]),
      normal[1] + (p[2] - q[2]) * (p[0] + q[0]),
      normal[2] + (p[0] - q[0]) * (p[1] + q[1]),
    ];
  });
  const drop = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  const axes = [0, 1, 2].filter((axis) => axis !== drop) as [number, number];
  const flat = polygon.map((p) => [p[axes[0]] as number, p[axes[1]] as number] as [number, number]);
  const signedArea = flat.reduce((sum, p, i) => {
    const q = flat[(i + 1) % flat.length] as [number, number];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const order = flat.map((_, i) => i);
  if (signedArea < 0) order.reverse();
  const cross2 = (a: [number, number], b: [number, number], c: [number, number]) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (
    p: [number, number],
    a: [number, number],
    b: [number, number],
    c: [number, number],
  ) => cross2(a, b, p) >= -1e-12 && cross2(b, c, p) >= -1e-12 && cross2(c, a, p) >= -1e-12;
  const triangles: Array<[number, number, number]> = [];
  let guard = order.length * order.length + 10;
  while (order.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < order.length; i++) {
      const prev = order[(i - 1 + order.length) % order.length] as number;
      const current = order[i] as number;
      const next = order[(i + 1) % order.length] as number;
      const a = flat[prev] as [number, number];
      const b = flat[current] as [number, number];
      const c = flat[next] as [number, number];
      if (cross2(a, b, c) <= 1e-12) continue;
      const blocked = order.some(
        (index) =>
          index !== prev &&
          index !== current &&
          index !== next &&
          inside(flat[index] as [number, number], a, b, c),
      );
      if (blocked) continue;
      triangles.push([prev, current, next]);
      order.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (order.length === 3) {
    triangles.push([order[0] as number, order[1] as number, order[2] as number]);
  }
  // Restore original winding when the polygon was reversed.
  if (signedArea < 0) {
    return triangles.map(([a, b, c]) => [a, c, b] as [number, number, number]);
  }
  return triangles;
}
