import type { BlenderMesh, BlenderMultires } from './scene-types';
import { MULTIRES_MAX_LEVELS } from './sculpt-multires';
import { clamp } from './sculpt-multires-clamp';
import { levelFromMesh } from './sculpt-multires-level-from-mesh';

/** Validated multires stack, or undefined when absent/malformed. */
export function multiresOf(mesh: BlenderMesh): BlenderMultires | undefined {
  const multires = mesh.sculpt?.multires;
  if (!multires || !Array.isArray(multires.levels) || multires.levels.length === 0) {
    return undefined;
  }
  const levels = multires.levels.slice(0, MULTIRES_MAX_LEVELS + 1).map((level) =>
    levelFromMesh({
      vertices: level.vertices ?? [],
      faces: level.faces ?? [],
      sculpt: {
        mask: level.mask ?? [],
        faceSets: level.faceSets ?? [],
        colors: level.colors ?? [],
      },
    }),
  );
  const top = levels.length - 1;
  return {
    levels,
    sculptLevel: Math.round(clamp(multires.sculptLevel, 0, top)),
    previewLevel: Math.round(clamp(multires.previewLevel, 0, top)),
    renderLevel: Math.round(clamp(multires.renderLevel, 0, top)),
    subdivisionType: multires.subdivisionType === 'simple' ? 'simple' : 'catmullClark',
  };
}
