import type { Vec3 } from '../scene-types';
import { clamp } from './paint-types';

/** Blender weight-paint colour ramp: blue (0) → cyan → green →
 * yellow → red (1). */
export function weightToColor(weight: number): Vec3 {
  const w = clamp(weight, 0, 1);
  const stops: Array<[number, Vec3]> = [
    [0, [0, 0, 1]],
    [0.25, [0, 1, 1]],
    [0.5, [0, 1, 0]],
    [0.75, [1, 1, 0]],
    [1, [1, 0, 0]],
  ];
  for (let i = 1; i < stops.length; i++) {
    const [hi, hiColor] = stops[i] as [number, Vec3];
    if (w <= hi) {
      const [lo, loColor] = stops[i - 1] as [number, Vec3];
      const t = hi === lo ? 0 : (w - lo) / (hi - lo);
      return [0, 1, 2].map(
        (axis) =>
          (loColor[axis] as number) + ((hiColor[axis] as number) - (loColor[axis] as number)) * t,
      ) as Vec3;
    }
  }
  return [1, 0, 0];
}
