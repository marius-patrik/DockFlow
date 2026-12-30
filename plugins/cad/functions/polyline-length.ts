import type { Vec3 } from './surfaces';
import { length } from './surfaces-length';
import { sub } from './surfaces-sub';

export function polylineLength(points: Vec3[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += length(sub(points[i] as Vec3, points[i - 1] as Vec3));
  }
  return total;
}
