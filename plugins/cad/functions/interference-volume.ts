import type { CadBounds } from './viewport';

/** Bbox interference volume between two bodies (0 = clear). */
export function interferenceVolume(a: CadBounds, b: CadBounds): number {
  let volume = 1;
  for (let axis = 0; axis < 3; axis++) {
    const overlap =
      Math.min(a.max[axis] ?? 0, b.max[axis] ?? 0) - Math.max(a.min[axis] ?? 0, b.min[axis] ?? 0);
    if (overlap <= 0) return 0;
    volume *= overlap;
  }
  return volume;
}
