import type { Vec3 } from '../scene-types';
import { clamp } from './clamp';

export function distanceToSegment(pointValue: Vec3, a: Vec3, b: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const lengthSq = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t =
    lengthSq === 0
      ? 0
      : clamp(
          ((pointValue[0] - a[0]) * ab[0] +
            (pointValue[1] - a[1]) * ab[1] +
            (pointValue[2] - a[2]) * ab[2]) /
            lengthSq,
          0,
          1,
        );
  return Math.hypot(
    pointValue[0] - (a[0] + ab[0] * t),
    pointValue[1] - (a[1] + ab[1] * t),
    pointValue[2] - (a[2] + ab[2] * t),
  );
}
