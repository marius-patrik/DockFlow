import type { BlenderMultires, BlenderMultiresLevel, Vec3 } from './scene-types';

function cloneLevel(level: BlenderMultiresLevel): BlenderMultiresLevel {
  return {
    vertices: level.vertices.map((v) => [...v] as Vec3),
    faces: level.faces.map((f) => [...f]),
    mask: [...level.mask],
    faceSets: [...level.faceSets],
    colors: level.colors.map((c) => [...c] as Vec3),
  };
}

export function cloneMultires(multires: BlenderMultires): BlenderMultires {
  return {
    levels: multires.levels.map(cloneLevel),
    sculptLevel: multires.sculptLevel,
    previewLevel: multires.previewLevel,
    renderLevel: multires.renderLevel,
    subdivisionType: multires.subdivisionType,
  };
}
