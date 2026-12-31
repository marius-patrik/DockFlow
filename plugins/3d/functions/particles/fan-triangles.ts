import type { BlenderMesh, Vec3 } from '../scene-types';
import { cross } from './cross';
import { length } from './length';
import { triangleCache } from './particle-catalogue';
import { sub } from './sub';

export function fanTriangles(mesh: BlenderMesh) {
  const cached = triangleCache.get(mesh);
  if (cached) return cached;
  const triangles: Array<{ a: number; b: number; c: number; face: number; area: number }> = [];
  mesh.faces.forEach((face, faceIndex) => {
    for (let i = 1; i + 1 < face.length; i++) {
      const a = face[0] as number;
      const b = face[i] as number;
      const c = face[i + 1] as number;
      const area =
        length(
          cross(
            sub(mesh.vertices[b] as Vec3, mesh.vertices[a] as Vec3),
            sub(mesh.vertices[c] as Vec3, mesh.vertices[a] as Vec3),
          ),
        ) / 2;
      triangles.push({ a, b, c, face: faceIndex, area });
    }
  });
  triangleCache.set(mesh, triangles);
  return triangles;
}
