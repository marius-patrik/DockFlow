import type { Vec } from './model';

/** Corner indices in a polyline: direction change above ~1 degree. */
export function cornerIndices(pts: Vec[], closed = false): number[] {
  const corners: number[] = [];
  const n = pts.length;
  const start = closed ? 0 : 1;
  const end = closed ? n : n - 1;
  for (let i = start; i < end; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i % n];
    const next = pts[(i + 1) % n];
    if (prev === undefined || cur === undefined || next === undefined) continue;
    const v1 = { x: cur.x - prev.x, y: cur.y - prev.y };
    const v2 = { x: next.x - cur.x, y: next.y - cur.y };
    const l1 = Math.hypot(v1.x, v1.y);
    const l2 = Math.hypot(v2.x, v2.y);
    if (l1 === 0 || l2 === 0) continue;
    const cos = (v1.x * v2.x + v1.y * v2.y) / (l1 * l2);
    if (cos < 0.99985) corners.push(i % n);
  }
  return corners;
}
