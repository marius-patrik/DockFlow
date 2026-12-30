import type { BlenderMesh } from '@/lib/blender/scene-types/object-types';
import { sculptDataOf } from './sculpt-data-of';
import type { SculptStatistics } from './sculpt-statistics-types';

export function sculptStatistics(mesh: BlenderMesh): SculptStatistics {
  const data = sculptDataOf(mesh);
  const masked = data.mask.filter((v) => v > 0.01).length;
  return {
    vertexCount: mesh.vertices.length,
    faceCount: mesh.faces.length,
    maskedVertices: masked,
    maskCoverage: mesh.vertices.length ? masked / mesh.vertices.length : 0,
    faceSetCount: new Set(data.faceSets.filter((id) => id > 0)).size,
    paintedVertices: data.colors.filter((c) => c[0] < 0.99 || c[1] < 0.99 || c[2] < 0.99).length,
    hiddenFaces: (data.hiddenFaces ?? []).filter(Boolean).length,
  };
}
