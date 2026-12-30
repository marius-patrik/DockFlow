import type { BlenderMetaballElement, Vec3 } from './scene-types';

/** Normalised distance q from the element core shape (element-local
 * point, already centred). q < 1 is inside the influence volume. */
export function normalisedDistance(element: BlenderMetaballElement, local: Vec3): number {
  const radius = Math.max(element.radius, 1e-6);
  const [x, y, z] = local;
  const [sx, sy, sz] = element.size;
  switch (element.type) {
    case 'ball':
      return Math.hypot(x, y, z) / radius;
    case 'capsule': {
      const half = Math.abs(sz);
      const clampedZ = Math.max(-half, Math.min(half, z));
      return Math.hypot(x, y, z - clampedZ) / radius;
    }
    case 'plane': {
      const dx = Math.max(Math.abs(x) - Math.abs(sx), 0);
      const dy = Math.max(Math.abs(y) - Math.abs(sy), 0);
      return Math.hypot(dx, dy, z) / radius;
    }
    case 'ellipsoid':
      return Math.hypot(
        x / (radius * Math.max(Math.abs(sx), 1e-6)),
        y / (radius * Math.max(Math.abs(sy), 1e-6)),
        z / (radius * Math.max(Math.abs(sz), 1e-6)),
      );
    case 'cube': {
      const dx = Math.max(Math.abs(x) - Math.abs(sx), 0);
      const dy = Math.max(Math.abs(y) - Math.abs(sy), 0);
      const dz = Math.max(Math.abs(z) - Math.abs(sz), 0);
      return Math.hypot(dx, dy, dz) / radius;
    }
  }
}
