import { MAX_VOLUME_CELLS } from './evaluate-volume';
import { clamp } from './evaluate-volume-clamp';
import { volumeCellCount } from './volume-cell-count';

export function normalizeResolution(
  resolution: [number, number, number],
): [number, number, number] {
  const res = resolution.map((axis) => Math.round(clamp(axis, 2, 64))) as [number, number, number];
  // Shrink the largest axis until the cell cap holds.
  while (volumeCellCount(res) > MAX_VOLUME_CELLS) {
    const axis = res.indexOf(Math.max(...res));
    if ((res[axis] as number) <= 2) break;
    res[axis] = (res[axis] as number) - 1;
  }
  return res;
}
