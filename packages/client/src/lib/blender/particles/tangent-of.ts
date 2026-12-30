import type { Vec3 } from '../scene-types';
import { cross } from './cross';
import { normalize } from './normalize';

export function tangentOf(normal: Vec3): Vec3 {
  const helper: Vec3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return normalize(cross(normal, helper), [1, 0, 0]);
}
