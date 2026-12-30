import type { SurfaceStatistics } from './evaluate-surface';
import { evaluateSurfaceMesh } from './evaluate-surface-mesh';
import type { BlenderSurface, Vec3 } from './scene-types';

export function surfaceStatistics(surface: BlenderSurface): SurfaceStatistics {
  const mesh = evaluateSurfaceMesh(surface);
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let area = 0;
  if (mesh) {
    for (const vertex of mesh.vertices) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis] as number, vertex[axis] as number);
        max[axis] = Math.max(max[axis] as number, vertex[axis] as number);
      }
    }
    for (const face of mesh.faces) {
      // Quad area as two triangles.
      const [a, b, c, d] = face.map((index) => mesh.vertices[index] as Vec3) as [
        Vec3,
        Vec3,
        Vec3,
        Vec3,
      ];
      const tri = (p: Vec3, q: Vec3, r: Vec3) => {
        const ux = q[0] - p[0];
        const uy = q[1] - p[1];
        const uz = q[2] - p[2];
        const vx = r[0] - p[0];
        const vy = r[1] - p[1];
        const vz = r[2] - p[2];
        return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      };
      area += tri(a, b, c) + tri(a, c, d);
    }
  }
  return {
    pointsU: surface.pointsU,
    pointsV: surface.pointsV,
    controlPoints: surface.points.length,
    vertices: mesh?.vertices.length ?? 0,
    faces: mesh?.faces.length ?? 0,
    area,
    bounds: { min, max },
    closedU: surface.cyclicU,
    closedV: surface.cyclicV,
  };
}
