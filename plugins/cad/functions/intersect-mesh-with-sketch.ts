import type { CadSketchEntity } from '../cad-types';
import type { SketchPoint } from './sketch-geometry';
import type { SketchFrame, Vec3 } from './sketch-planes';
import { dot3 } from './sketch-planes-dot3';
import { sub3 } from './sketch-planes-sub3';
import { worldPointToSketch } from './world-point-to-sketch';

/**
 * Intersect a triangle mesh with the sketch plane: section
 * segments in sketch coordinates, reference role (§3 intersect
 * geometry). Degenerate/coplanar triangles contribute nothing.
 */
export function intersectMeshWithSketch(
  frame: SketchFrame,
  positions: number[],
  indices: number[],
): CadSketchEntity[] {
  const entities: CadSketchEntity[] = [];
  const vertex = (index: number): Vec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  const triangles = Math.min(Math.floor(indices.length / 3), 200_000);
  for (let t = 0; t < triangles; t++) {
    const verts = [0, 1, 2].map((k) => vertex(indices[t * 3 + k] ?? 0));
    const distances = verts.map((v) => dot3(sub3(v, frame.origin), frame.normal));
    const crossings: SketchPoint[] = [];
    for (let e = 0; e < 3; e++) {
      const a = verts[e] as Vec3;
      const b = verts[(e + 1) % 3] as Vec3;
      const da = distances[e] as number;
      const db = distances[(e + 1) % 3] as number;
      if ((da < 0 && db < 0) || (da > 0 && db > 0) || da === db) continue;
      const f = da / (da - db);
      const hit: Vec3 = [
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
      ];
      crossings.push(worldPointToSketch(frame, hit));
    }
    if (crossings.length === 2) {
      const [a, b] = crossings as [SketchPoint, SketchPoint];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9)
        entities.push({ type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], role: 'reference' });
    }
  }
  return entities;
}
