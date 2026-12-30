import type { Mat3 } from './evaluate-lattice';
import type { Vec3 } from './scene-types';

/** Rotation matrix for Euler XYZ (three.js viewport convention:
 * R = Rx * Ry * Rz). */
export function rotationMatrix([x, y, z]: Vec3): Mat3 {
  const cx = Math.cos(x);
  const sx = Math.sin(x);
  const cy = Math.cos(y);
  const sy = Math.sin(y);
  const cz = Math.cos(z);
  const sz = Math.sin(z);
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ];
}
