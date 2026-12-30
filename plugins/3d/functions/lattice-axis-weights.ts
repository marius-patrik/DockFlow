import { clamp } from './evaluate-lattice-clamp';
import type { LatticeInterpolation } from './scene-types';

/** Interpolation weights along one axis at normalised coordinate t
 * (0..1 across the box; outside values extrapolate). Returns merged
 * [pointIndex, weight] pairs summing to 1. Cardinal is Catmull-Rom
 * (interpolating, overshoots), B-spline is the cubic B-spline basis
 * (smooth, does not reach the outer points) — Blender's KEY_CARDINAL
 * / KEY_BSPLINE behaviour. With only 2 points every type is linear. */
export function latticeAxisWeights(
  count: number,
  interpolation: LatticeInterpolation,
  t: number,
): Array<[number, number]> {
  if (count <= 1) return [[0, 1]];
  const x = t * (count - 1);
  if (interpolation === 'linear' || count === 2) {
    const i = clamp(Math.floor(x), 0, count - 2);
    const f = x - i;
    return [
      [i, 1 - f],
      [i + 1, f],
    ];
  }
  const i = clamp(Math.floor(x), 0, count - 2);
  const f = x - i;
  const f2 = f * f;
  const f3 = f2 * f;
  const basis =
    interpolation === 'cardinal'
      ? [
          -0.5 * f3 + f2 - 0.5 * f,
          1.5 * f3 - 2.5 * f2 + 1,
          -1.5 * f3 + 2 * f2 + 0.5 * f,
          0.5 * f3 - 0.5 * f2,
        ]
      : [(1 - f) ** 3 / 6, (3 * f3 - 6 * f2 + 4) / 6, (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, f3 / 6];
  const merged = new Map<number, number>();
  basis.forEach((weight, offset) => {
    const index = clamp(i - 1 + offset, 0, count - 1);
    merged.set(index, (merged.get(index) ?? 0) + weight);
  });
  return [...merged.entries()].filter(([, weight]) => Math.abs(weight) > 1e-15);
}
