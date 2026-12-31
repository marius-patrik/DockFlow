import type { BlenderMesh, Vec3 } from '../scene-types';
import { sculptDataOf } from '../sculpt';
import { paintDataOf } from './paint-data-of';
import type { PaintSample } from './paint-statistics-types';

/** Sample colour + weights at the nearest vertex (eyedropper). */
export function samplePaint(mesh: BlenderMesh, point: Vec3): PaintSample {
  const sculpt = sculptDataOf(mesh);
  const data = paintDataOf(mesh);
  let nearest = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  mesh.vertices.forEach((vertex, index) => {
    const d = Math.hypot(vertex[0] - point[0], vertex[1] - point[1], vertex[2] - point[2]);
    if (d < nearestDistance) {
      nearestDistance = d;
      nearest = index;
    }
  });
  return {
    vertex: nearest,
    color: sculpt.colors[nearest] ?? [1, 1, 1],
    weights: data.vertexGroups.map((g) => ({
      group: g.name,
      weight: g.weights[nearest] ?? 0,
    })),
  };
}
