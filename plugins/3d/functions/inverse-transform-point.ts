import type { Mat3 } from './evaluate-lattice';
import { rotationMatrix } from './evaluate-lattice-rotation-matrix';
import type { BlenderTransform, Vec3 } from './scene-types';

const applyTransposed = (m: Mat3, v: Vec3): Vec3 =>
  [0, 1, 2].map(
    (axis) =>
      (m[0][axis] as number) * v[0] + (m[1][axis] as number) * v[1] + (m[2][axis] as number) * v[2],
  ) as Vec3;

/** World -> local, the inverse of transformPoint. Zero scale axes
 * collapse to the origin on that axis instead of dividing by zero. */
export function inverseTransformPoint(transform: BlenderTransform, point: Vec3): Vec3 {
  const delta: Vec3 = [
    point[0] - transform.position[0],
    point[1] - transform.position[1],
    point[2] - transform.position[2],
  ];
  const unrotated = applyTransposed(rotationMatrix(transform.rotation), delta);
  return unrotated.map((value, axis) => {
    const scale = transform.scale[axis] as number;
    return Math.abs(scale) < 1e-12 ? 0 : value / scale;
  }) as Vec3;
}
