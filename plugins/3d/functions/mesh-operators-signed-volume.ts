import type { BlenderMesh, Vec3 } from './scene-types';

export function signedVolume(mesh: BlenderMesh): number {
  let volume = 0;
  for (const face of mesh.faces) {
    const a = mesh.vertices[face[0] as number] as Vec3;
    for (let i = 1; i < face.length - 1; i++) {
      const b = mesh.vertices[face[i] as number] as Vec3;
      const c = mesh.vertices[face[i + 1] as number] as Vec3;
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) +
          a[1] * (b[2] * c[0] - b[0] * c[2]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
  }
  return volume;
}
