import type { Mat3 } from './evaluate-lattice';
import { rotationMatrix } from './evaluate-lattice-rotation-matrix';
import type { BlenderTransform, Vec3 } from './scene-types';

const applyMatrix = (m: Mat3, v: Vec3): Vec3 =>
  m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as Vec3;

/** Local -> world: position + R * (scale * point). */
export function transformPoint(transform: BlenderTransform, point: Vec3): Vec3 {
  const scaled: Vec3 = [
    point[0] * transform.scale[0],
    point[1] * transform.scale[1],
    point[2] * transform.scale[2],
  ];
  const rotated = applyMatrix(rotationMatrix(transform.rotation), scaled);
  return [
    rotated[0] + transform.position[0],
    rotated[1] + transform.position[1],
    rotated[2] + transform.position[2],
  ];
}
