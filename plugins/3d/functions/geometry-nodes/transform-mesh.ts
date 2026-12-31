import type { BlenderMesh, Vec3 } from '../scene-types';
import { rotateVec } from './rotate-vec';

export function transformMesh(
  mesh: BlenderMesh,
  translation: Vec3,
  rotation: Vec3,
  scale: Vec3,
): BlenderMesh {
  return {
    vertices: mesh.vertices.map((v) => {
      const scaled: Vec3 = [v[0] * scale[0], v[1] * scale[1], v[2] * scale[2]];
      const rotated = rotateVec(scaled, rotation);
      return [
        rotated[0] + translation[0],
        rotated[1] + translation[1],
        rotated[2] + translation[2],
      ];
    }),
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
    ...(mesh.faceMaterialIndices ? { faceMaterialIndices: [...mesh.faceMaterialIndices] } : {}),
  };
}
