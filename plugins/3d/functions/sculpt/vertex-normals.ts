import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types/object-types';
import { faceNormal } from '../face-normal';

export function vertexNormals(mesh: BlenderMesh): Vec3[] {
  const normals = mesh.vertices.map((): Vec3 => [0, 0, 0]);
  for (const face of mesh.faces) {
    const n = faceNormal(mesh, face);
    // Area weighting via Newell magnitude is lost in faceNormal's
    // normalisation; unit face normals are the sculpt convention here.
    for (const index of face) {
      const acc = normals[index] as Vec3;
      acc[0] += n[0];
      acc[1] += n[1];
      acc[2] += n[2];
    }
  }
  return normals.map((n) => {
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / len, n[1] / len, n[2] / len] as Vec3;
  });
}
