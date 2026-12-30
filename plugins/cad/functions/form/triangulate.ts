import type { FormNet, Vec3 } from './form-types';

export function triangulate(net: FormNet): Array<[Vec3, Vec3, Vec3]> {
  const triangles: Array<[Vec3, Vec3, Vec3]> = [];
  for (const face of net.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      triangles.push([
        net.vertices[face[0] as number] as Vec3,
        net.vertices[face[i] as number] as Vec3,
        net.vertices[face[i + 1] as number] as Vec3,
      ]);
    }
  }
  return triangles;
}
