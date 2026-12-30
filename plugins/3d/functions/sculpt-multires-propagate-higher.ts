import type { BlenderMultires, BlenderMultiresLevel } from './scene-types';
import { add } from './sculpt-multires-add';
import { captureDisplacements } from './sculpt-multires-capture-displacements';
import { subdivideLevel } from './subdivide-level';

/** Re-evaluate levels above `from` preserving their displacements. */
export function propagateHigher(
  multires: BlenderMultires,
  from: number,
  displacements = captureDisplacements(multires, from),
): void {
  for (let k = from + 1; k < multires.levels.length; k++) {
    const lower = multires.levels[k - 1] as BlenderMultiresLevel;
    const { basePositions } = subdivideLevel(lower, multires.subdivisionType);
    const upper = multires.levels[k] as BlenderMultiresLevel;
    upper.vertices = basePositions.map((p, i) => add(p, displacements[k]?.[i] ?? [0, 0, 0]));
  }
}
