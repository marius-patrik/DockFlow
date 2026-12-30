import type { Vec } from '../model';
import { segmentIntersection } from './segment-intersection';

/** Split one closed polygon by a cutting polyline through it. */
export function splitPolygon(polygon: Vec[], cut: Vec[]): Vec[][] | null {
  const hits: { point: Vec; edge: number; t: number; cutIndex: number; u: number }[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    if (a === undefined || b === undefined) continue;
    for (let j = 0; j < cut.length - 1; j++) {
      const cutA = cut[j];
      const cutB = cut[j + 1];
      if (!cutA || !cutB) continue;
      const hit = segmentIntersection(a, b, cutA, cutB);
      if (hit) hits.push({ point: hit.point, edge: i, t: hit.t, cutIndex: j, u: hit.u });
    }
  }
  if (hits.length < 2) return null;
  hits.sort((x, y) => x.cutIndex + x.u - (y.cutIndex + y.u));
  const first = hits[0];
  const last = hits[hits.length - 1];
  if (!first || !last) return null;
  const cutMiddle = [first.point, ...cut.slice(first.cutIndex + 1, last.cutIndex + 1), last.point];
  const walk = (from: NonNullable<typeof first>, to: NonNullable<typeof last>): Vec[] => {
    const out = [from.point];
    let i = (from.edge + 1) % polygon.length;
    let guard = 0;
    while (i !== (to.edge + 1) % polygon.length && guard++ <= polygon.length + 1) {
      const vertex = polygon[i];
      if (vertex) out.push(vertex);
      i = (i + 1) % polygon.length;
    }
    out.push(to.point);
    return out;
  };
  const sideA = [...walk(first, last), ...cutMiddle.slice(1, -1).reverse()];
  const sideB = [...walk(last, first), ...cutMiddle.slice(1, -1)];
  return [sideA, sideB].filter((side) => side.length >= 3);
}
