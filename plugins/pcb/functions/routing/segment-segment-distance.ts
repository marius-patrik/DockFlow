import { pointSegmentDistance } from '../board';
import type { Point } from './routing-types';

export function segmentSegmentDistance(a: Point, b: Point, c: Point, d: Point): number {
  const orient = (p: Point, q: Point, r: Point) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 * o2 < 0 && o3 * o4 < 0) return 0;
  return Math.min(
    pointSegmentDistance(c[0], c[1], a, b),
    pointSegmentDistance(d[0], d[1], a, b),
    pointSegmentDistance(a[0], a[1], c, d),
    pointSegmentDistance(b[0], b[1], c, d),
  );
}
