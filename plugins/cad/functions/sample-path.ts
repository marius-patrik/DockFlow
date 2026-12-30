import type { CadSketchEntity } from '../cad-types';
import { circleThrough, type SketchPoint } from './sketch-geometry';

/** Point + unit tangent at arc length `s` along a line/arc/circle. */
export function samplePath(
  entity: CadSketchEntity,
  s: number,
): { point: SketchPoint; tangent: SketchPoint } {
  if (entity.type === 'line') {
    const a: SketchPoint = [entity.x1, entity.y1];
    const b: SketchPoint = [entity.x2, entity.y2];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tangent: SketchPoint = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    return { point: [a[0] + tangent[0] * s, a[1] + tangent[1] * s], tangent };
  }
  const circ =
    entity.type === 'circle'
      ? { cx: entity.cx, cy: entity.cy, r: entity.r }
      : circleThrough([entity.x1, entity.y1], [entity.xm, entity.ym], [entity.x2, entity.y2]);
  if (!circ) return { point: [0, 0], tangent: [1, 0] };
  const startAngle =
    entity.type === 'circle' ? Math.PI / 2 : Math.atan2(entity.y1 - circ.cy, entity.x1 - circ.cx);
  const direction =
    entity.type === 'arc'
      ? Math.sign(
          (entity.xm - circ.cx) * (entity.y2 - entity.y1) -
            (entity.ym - circ.cy) * (entity.x2 - entity.x1),
        ) || 1
      : -1;
  const angle = startAngle + (direction * s) / circ.r;
  const point: SketchPoint = [
    circ.cx + circ.r * Math.cos(angle),
    circ.cy + circ.r * Math.sin(angle),
  ];
  const tangent: SketchPoint = [-direction * Math.sin(angle), direction * Math.cos(angle)];
  return { point, tangent };
}
