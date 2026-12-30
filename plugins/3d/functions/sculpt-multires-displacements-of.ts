import type { BlenderMultires, BlenderMultiresLevel, Vec3 } from './scene-types';
import { sub } from './sculpt-multires-sub';
import { subdivideLevel } from './subdivide-level';

/** Displacements of level k over the subdivided level k−1. */
export function displacementsOf(multires: BlenderMultires, k: number): Vec3[] {
  const lower = multires.levels[k - 1] as BlenderMultiresLevel;
  const upper = multires.levels[k] as BlenderMultiresLevel;
  const { basePositions } = subdivideLevel(lower, multires.subdivisionType);
  return upper.vertices.map((v, i) => sub(v, basePositions[i] ?? v));
}
