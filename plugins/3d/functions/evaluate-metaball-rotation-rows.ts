import type { Vec3 } from './scene-types';

/** Euler XYZ rotation matrix rows. */
export function rotationRows(rotation: Vec3): [Vec3, Vec3, Vec3] {
  const [cx, cy, cz] = rotation.map(Math.cos) as Vec3;
  const [sx, sy, sz] = rotation.map(Math.sin) as Vec3;
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ];
}
