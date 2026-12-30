import { normalizePointCloud } from './normalize-point-cloud';
import type { BlenderMesh, BlenderPointCloud, Vec3 } from './scene-types';

/** Convert to mesh: one octahedron per point scaled by its radius
 * (6 vertices, 8 faces). Null for an empty cloud. */
export function evaluatePointCloudMesh(input: BlenderPointCloud): BlenderMesh | null {
  const cloud = normalizePointCloud(input);
  if (cloud.points.length === 0) return null;
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (const point of cloud.points) {
    const base = vertices.length;
    const r = point.radius;
    const [x, y, z] = point.co;
    vertices.push(
      [x + r, y, z],
      [x - r, y, z],
      [x, y + r, z],
      [x, y - r, z],
      [x, y, z + r],
      [x, y, z - r],
    );
    // Outward-wound octahedron faces (top/bottom pyramids).
    faces.push(
      [base + 2, base + 4, base + 0],
      [base + 2, base + 0, base + 5],
      [base + 2, base + 5, base + 1],
      [base + 2, base + 1, base + 4],
      [base + 3, base + 0, base + 4],
      [base + 3, base + 5, base + 0],
      [base + 3, base + 1, base + 5],
      [base + 3, base + 4, base + 1],
    );
  }
  return { vertices, faces };
}
