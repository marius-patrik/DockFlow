import type { CadSketchEntity, CadSketchPoint, CadSketchReference3d } from '../cad-types';
import type { SketchPoint } from './sketch-geometry';
import type { ProjectedSketchGeometry, SketchFrame, Vec3 } from './sketch-planes';
import { worldPointToSketch } from './world-point-to-sketch';

/**
 * Project included 3D geometry onto the sketch frame: points stay
 * reference points, line/polyline segments become reference-role
 * line entities (project geometry / include 3D geometry, §3).
 */
export function projectToSketch(
  frame: SketchFrame,
  items: CadSketchReference3d[],
): ProjectedSketchGeometry {
  const entities: CadSketchEntity[] = [];
  const points: CadSketchPoint[] = [];
  for (const item of items.slice(0, 1000)) {
    const projected = (item.points ?? [])
      .filter((p) => Array.isArray(p) && p.every((v) => Number.isFinite(v)))
      .map((p) => worldPointToSketch(frame, p as Vec3));
    if (item.kind === 'point') {
      projected.forEach((p, i) => {
        points.push({ id: `${item.id}-${i}`, x: p[0], y: p[1], role: 'reference' });
      });
      continue;
    }
    for (let i = 1; i < projected.length; i++) {
      const a = projected[i - 1] as SketchPoint;
      const b = projected[i] as SketchPoint;
      entities.push({ type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], role: 'reference' });
    }
  }
  return { entities, points };
}
