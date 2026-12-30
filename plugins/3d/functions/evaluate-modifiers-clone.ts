import type { BlenderMesh, Vec3 } from './scene-types';

export const clone = (m: BlenderMesh): BlenderMesh => ({
  vertices: m.vertices.map((v) => [...v] as Vec3),
  faces: m.faces.map((f) => [...f]),
  ...(m.shadeSmooth !== undefined ? { shadeSmooth: m.shadeSmooth } : {}),
});
