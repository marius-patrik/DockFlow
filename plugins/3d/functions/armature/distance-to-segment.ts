import type { Vec3 } from '../scene-types';
import { add } from './add';
import { clamp } from './clamp';
import { length } from './length';
import { scaleVec } from './scale-vec';
import { sub } from './sub';

export function distanceToSegment(point: Vec3, a: Vec3, b: Vec3): number {
  const ab = sub(b, a);
  const denom = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t =
    denom === 0
      ? 0
      : clamp(
          ((point[0] - a[0]) * ab[0] + (point[1] - a[1]) * ab[1] + (point[2] - a[2]) * ab[2]) /
            denom,
          0,
          1,
        );
  return length(sub(point, add(a, scaleVec(ab, t))));
}
