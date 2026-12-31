import { rotationRows } from './evaluate-metaball-rotation-rows';
import type { Vec3 } from './scene-types';

export function rotateInverse(rotation: Vec3, v: Vec3): Vec3 {
  const rows = rotationRows(rotation);
  return [
    rows[0][0] * v[0] + rows[1][0] * v[1] + rows[2][0] * v[2],
    rows[0][1] * v[0] + rows[1][1] * v[1] + rows[2][1] * v[2],
    rows[0][2] * v[0] + rows[1][2] * v[1] + rows[2][2] * v[2],
  ];
}
