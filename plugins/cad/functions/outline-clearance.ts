import type { Point } from './electronics';
import { clamp } from './electronics-clamp';
import { pointInPolygon } from './electronics-point-in-polygon';

function segmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0 ? 0 : clamp(((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq, 0, 1);
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}

/** Signed distance to the outline: positive inside, negative outside. */
export function outlineClearance(point: Point, polygon: Point[]): number {
  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < polygon.length; i++)
    min = Math.min(min, segmentDistance(point, polygon[i]!, polygon[(i + 1) % polygon.length]!));
  return pointInPolygon(point, polygon) ? min : -min;
}
