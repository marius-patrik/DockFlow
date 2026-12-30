import type { Vec3 } from './surfaces';
import { isVec } from './surfaces-is-vec';
import { length } from './surfaces-length';
import { sub } from './surfaces-sub';

/** Clean a polyline: finite Vec3 points only, consecutive dupes dropped. */
export function cleanPolyline(value: unknown): Vec3[] {
  if (!Array.isArray(value)) return [];
  const points: Vec3[] = [];
  for (const entry of value.slice(0, 1000)) {
    if (!isVec(entry)) continue;
    const point: Vec3 = [entry[0], entry[1], entry[2]];
    const last = points[points.length - 1];
    if (!last || length(sub(point, last)) > 1e-12) points.push(point);
  }
  return points;
}
