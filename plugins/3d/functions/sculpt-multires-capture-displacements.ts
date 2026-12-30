import type { BlenderMultires, Vec3 } from './scene-types';
import { displacementsOf } from './sculpt-multires-displacements-of';

/** Displacements above `from`, captured BEFORE the level at `from`
 * changes — capturing after would absorb the edit into the
 * displacement and the higher levels would not move. */
export function captureDisplacements(multires: BlenderMultires, from: number): Vec3[][] {
  const displacements: Vec3[][] = [];
  for (let k = from + 1; k < multires.levels.length; k++) {
    displacements[k] = displacementsOf(multires, k);
  }
  return displacements;
}
