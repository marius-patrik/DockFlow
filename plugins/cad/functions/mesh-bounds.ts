import type { CadBounds } from './viewport';
import type { CadVec3 } from './viewport-types';

export function meshBounds(positions: ArrayLike<number>): CadBounds | null {
  if (positions.length < 3) return null;
  const min: CadVec3 = [Infinity, Infinity, Infinity];
  const max: CadVec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis] ?? Number.NaN;
      if (!Number.isFinite(value)) continue;
      min[axis] = Math.min(min[axis] ?? 0, value);
      max[axis] = Math.max(max[axis] ?? 0, value);
    }
  }
  if (!Number.isFinite(min[0])) return null;
  const size: CadVec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return {
    min,
    max,
    size,
    centre: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    diagonal: Math.hypot(...size),
  };
}
