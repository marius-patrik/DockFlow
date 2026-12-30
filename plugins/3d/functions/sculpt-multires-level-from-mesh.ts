import type { BlenderMesh, BlenderMultiresLevel, Vec3 } from './scene-types';
import { clamp } from './sculpt-multires-clamp';

export function levelFromMesh(mesh: BlenderMesh): BlenderMultiresLevel {
  const data = mesh.sculpt;
  return {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    mask: mesh.vertices.map((_, i) => clamp(data?.mask[i] ?? 0, 0, 1)),
    faceSets: mesh.faces.map((_, i) => Math.max(0, Math.round(data?.faceSets[i] ?? 0))),
    colors: mesh.vertices.map((_, i) => {
      const c = data?.colors[i];
      return c
        ? ([clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)] as Vec3)
        : ([1, 1, 1] as Vec3);
    }),
  };
}
