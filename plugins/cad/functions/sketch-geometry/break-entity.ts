import type { CadSketchEntity } from '../../cad-types';
import { arcSweep } from './arc-sweep';
import { circleThrough } from './circle-through';
import type { SketchPoint } from './part-01';
import { trimExtendLine } from './trim-extend-line';

/** Break a line/arc at a parameter into two entities. */
export function breakEntity(e: CadSketchEntity, at: number): CadSketchEntity[] {
  const t = Math.min(0.999, Math.max(0.001, at));
  if (e.type === 'line') return [...trimExtendLine(e, 0, t), ...trimExtendLine(e, t, 1)];
  if (e.type === 'arc') {
    const circ = circleThrough([e.x1, e.y1], [e.xm, e.ym], [e.x2, e.y2]);
    if (!circ) return [e];
    const centre: SketchPoint = [circ.cx, circ.cy];
    const ang = (p: SketchPoint) => Math.atan2(p[1] - centre[1], p[0] - centre[0]);
    const [a0, am, a1] = [ang([e.x1, e.y1]), ang([e.xm, e.ym]), ang([e.x2, e.y2])];
    const sweep = arcSweep(a0, am, a1);
    const atAngle = (f: number): SketchPoint => [
      centre[0] + circ.r * Math.cos(a0 + sweep * f),
      centre[1] + circ.r * Math.sin(a0 + sweep * f),
    ];
    const arcOf = (f0: number, f1: number): CadSketchEntity => {
      const [s, m, end] = [atAngle(f0), atAngle((f0 + f1) / 2), atAngle(f1)];
      return { type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: end[0], y2: end[1] };
    };
    return [arcOf(0, t), arcOf(t, 1)];
  }
  return [e];
}
