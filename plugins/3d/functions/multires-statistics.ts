import { multiresOf } from './multires-of';
import type { BlenderMesh } from './scene-types';
import type { SculptMultiresStatistics } from './sculpt-multires';

export function multiresStatistics(mesh: BlenderMesh): SculptMultiresStatistics {
  const multires = multiresOf(mesh);
  if (!multires) {
    return {
      hasMultires: false,
      levelCount: 0,
      sculptLevel: 0,
      previewLevel: 0,
      renderLevel: 0,
      subdivisionType: 'catmullClark',
      levels: [],
    };
  }
  return {
    hasMultires: true,
    levelCount: multires.levels.length,
    sculptLevel: multires.sculptLevel,
    previewLevel: multires.previewLevel,
    renderLevel: multires.renderLevel,
    subdivisionType: multires.subdivisionType,
    levels: multires.levels.map((level) => ({
      vertices: level.vertices.length,
      faces: level.faces.length,
    })),
  };
}
