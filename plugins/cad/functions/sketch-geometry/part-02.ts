/** Part 2 of 2 — split from ../sketch-geometry.ts; entry re-exports all parts. */
import type { CadSketchEntity } from '../cad-types';
import type { SketchPoint } from './part-01';
import { dist, entityEndpoints, entityMidpoint, segmentIntersection } from './part-01';

// sketchHealth lives in ./sketch-health (one canonical definition).

// --- Snaps ----------------------------------------------------------

export interface SnapCandidate {
  kind: 'endpoint' | 'midpoint' | 'centre' | 'intersection' | 'grid' | 'angle';
  point: SketchPoint;
  distance: number;
  entity?: number;
}

export function snapCandidates(
  entities: CadSketchEntity[],
  cursor: SketchPoint,
  options: { gridSpacing?: number; angleIncrementDeg?: number; origin?: SketchPoint } = {},
): SnapCandidate[] {
  const out: SnapCandidate[] = [];
  const push = (kind: SnapCandidate['kind'], point: SketchPoint, entity?: number) =>
    out.push({
      kind,
      point,
      distance: dist(cursor, point),
      ...(entity === undefined ? {} : { entity }),
    });
  entities.forEach((e, i) => {
    for (const p of entityEndpoints(e)) push('endpoint', p, i);
    push(e.type === 'circle' ? 'centre' : 'midpoint', entityMidpoint(e), i);
  });
  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length; j++) {
      const [a, b] = [entities[i], entities[j]] as [CadSketchEntity, CadSketchEntity];
      if (a.type !== 'line' || b.type !== 'line') continue;
      const point = segmentIntersection([a.x1, a.y1], [a.x2, a.y2], [b.x1, b.y1], [b.x2, b.y2]);
      if (point) push('intersection', point, i);
    }
  }
  if (options.gridSpacing && options.gridSpacing > 0) {
    const g = options.gridSpacing;
    push('grid', [Math.round(cursor[0] / g) * g, Math.round(cursor[1] / g) * g]);
  }
  if (options.angleIncrementDeg && options.origin) {
    const origin = options.origin;
    const angle = Math.atan2(cursor[1] - origin[1], cursor[0] - origin[0]);
    const inc = (options.angleIncrementDeg * Math.PI) / 180;
    const snapped = Math.round(angle / inc) * inc;
    const radius = dist(cursor, origin);
    push('angle', [origin[0] + radius * Math.cos(snapped), origin[1] + radius * Math.sin(snapped)]);
  }
  return out.sort((x, y) => x.distance - y.distance);
}

export const CAD_SKETCH_BUILDERS = [
  'line-chain',
  'rectangle-corner',
  'rectangle-centre',
  'rectangle-three-point',
  'circle-centre-diameter',
  'circle-two-point',
  'circle-three-point',
  'arc-three-point',
  'arc-centre-point',
  'arc-tangent',
  'ellipse',
  'polygon-circumscribed',
  'polygon-inscribed',
  'polygon-edge',
  'slot-centre-to-centre',
  'slot-overall',
  'slot-centre-point',
  'slot-three-point-arc',
  'spline-control',
  'spline-fit',
  'conic',
] as const;
export const CAD_SKETCH_TRANSFORMS = [
  'mirror',
  'circular-pattern',
  'rectangular-pattern',
  'offset',
  'scale',
  'move-copy',
  'rotate',
  'trim-extend',
  'break',
  'fillet-corner',
  'chamfer-corner',
] as const;
