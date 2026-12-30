import type { BlenderMesh, Vec3 } from './scene-types';

export function cloneMesh(mesh: BlenderMesh): BlenderMesh {
  return {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}
