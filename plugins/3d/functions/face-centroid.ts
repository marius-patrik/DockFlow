import type { BlenderMesh, Vec3 } from './scene-types';

export function faceCentroid(mesh: BlenderMesh, face: number[]): Vec3 {
  const c: Vec3 = [0, 0, 0];
  for (const index of face) {
    const v = mesh.vertices[index] as Vec3;
    c[0] += v[0];
    c[1] += v[1];
    c[2] += v[2];
  }
  return [c[0] / face.length, c[1] / face.length, c[2] / face.length];
}
