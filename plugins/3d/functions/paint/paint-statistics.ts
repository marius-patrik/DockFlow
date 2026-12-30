import type { BlenderMesh } from '../scene-types';
import { sculptDataOf } from '../sculpt';
import { paintDataOf } from './paint-data-of';
import type { PaintStatistics } from './paint-statistics-types';

export function paintStatistics(mesh: BlenderMesh): PaintStatistics {
  const sculpt = sculptDataOf(mesh);
  const data = paintDataOf(mesh);
  return {
    vertexCount: mesh.vertices.length,
    paintedVertices: sculpt.colors.filter((c) => c[0] < 0.99 || c[1] < 0.99 || c[2] < 0.99).length,
    groupCount: data.vertexGroups.length,
    activeGroup: data.activeGroup ?? null,
    groups: data.vertexGroups.map((group) => ({
      name: group.name,
      locked: group.locked === true,
      weightedVertices: group.weights.filter((w) => w > 0.001).length,
      maxWeight: Math.max(...group.weights, 0),
      meanWeight: group.weights.length
        ? group.weights.reduce((sum, w) => sum + w, 0) / group.weights.length
        : 0,
    })),
    paletteCount: data.palettes.length,
  };
}
