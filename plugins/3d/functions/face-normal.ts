import type { BlenderMesh, Vec3 } from './scene-types';

export function faceNormal(mesh: BlenderMesh, face: number[]): Vec3 {
  // Newell normal: robust for ngons.
  const n: Vec3 = [0, 0, 0];
  for (let i = 0; i < face.length; i++) {
    const a = mesh.vertices[face[i] as number] as Vec3;
    const b = mesh.vertices[face[(i + 1) % face.length] as number] as Vec3;
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}
