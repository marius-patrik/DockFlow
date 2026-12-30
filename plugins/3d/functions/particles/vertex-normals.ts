import { faceNormal } from '../face-normal';
import type { BlenderMesh, Vec3 } from '../scene-types';
import { add } from './add';
import { normalize } from './normalize';
import { normalCache } from './particle-catalogue';

export function vertexNormals(mesh: BlenderMesh): Vec3[] {
  const cached = normalCache.get(mesh);
  if (cached) return cached;
  const normals: Vec3[] = mesh.vertices.map(() => [0, 0, 0]);
  for (const face of mesh.faces) {
    const normal = faceNormal(mesh, face);
    for (const vertex of face) {
      const current = normals[vertex] as Vec3;
      normals[vertex] = add(current, normal);
    }
  }
  const result = normals.map((normal) => normalize(normal));
  normalCache.set(mesh, result);
  return result;
}
