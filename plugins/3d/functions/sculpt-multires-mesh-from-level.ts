import { cloneMultires } from './clone-multires';
import type { BlenderMesh, BlenderMultires, BlenderMultiresLevel, Vec3 } from './scene-types';

export function meshFromLevel(
  mesh: BlenderMesh,
  multires: BlenderMultires,
  levelIndex: number,
): BlenderMesh {
  const level = multires.levels[levelIndex] as BlenderMultiresLevel;
  return {
    vertices: level.vertices.map((v) => [...v] as Vec3),
    faces: level.faces.map((f) => [...f]),
    shadeSmooth: mesh.shadeSmooth,
    sculpt: {
      mask: [...level.mask],
      faceSets: [...level.faceSets],
      colors: level.colors.map((c) => [...c] as Vec3),
      multires: cloneMultires(multires),
    },
  };
}
