import { dot } from './evaluate-metaball-dot';
import { rotationRows } from './evaluate-metaball-rotation-rows';
import type { Vec3 } from './scene-types';

export function rotate(rotation: Vec3, v: Vec3): Vec3 {
  const rows = rotationRows(rotation);
  return [dot(rows[0], v), dot(rows[1], v), dot(rows[2], v)];
}
