import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { dist } from './dist';
import { dot } from './dot';
import { line } from './line';
import type { SketchPoint } from './part-01';
import { perp } from './perp';
import { scalePt } from './scale-pt';
import { sub } from './sub';
import { unit } from './unit';

export function buildArc(
  mode: 'three-point' | 'centre-point' | 'tangent',
  a: SketchPoint,
  b: SketchPoint,
  c?: SketchPoint,
): CadSketchEntity[] {
  if (mode === 'three-point' && c) {
    return [{ type: 'arc', x1: a[0], y1: a[1], xm: b[0], ym: b[1], x2: c[0], y2: c[1] }];
  }
  if (mode === 'centre-point' && c) {
    // a = centre, b = start, c = end; mid at half-angle on radius
    const r = dist(a, b);
    const midAngle =
      (Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.atan2(c[1] - a[1], c[0] - a[0])) / 2;
    const mid: SketchPoint = [a[0] + r * Math.cos(midAngle), a[1] + r * Math.sin(midAngle)];
    return [{ type: 'arc', x1: b[0], y1: b[1], xm: mid[0], ym: mid[1], x2: c[0], y2: c[1] }];
  }
  // tangent: a = start, b = tangent direction point, c = end.
  // Mid point chosen so the arc is tangent to a→b at a: centre on
  // the perpendicular through a, equidistant to a and c.
  if (!c) return [];
  const dir = unit(sub(b, a));
  const n = perp(dir);
  const denom = 2 * dot(sub(c, a), n);
  if (Math.abs(denom) < 1e-12) return [line(a, c)];
  const t = dot(sub(c, a), sub(c, a)) / denom;
  const centre = add(a, scalePt(n, t));
  const midAngle =
    (Math.atan2(a[1] - centre[1], a[0] - centre[0]) +
      Math.atan2(c[1] - centre[1], c[0] - centre[0])) /
    2;
  const r = Math.abs(t);
  const mid: SketchPoint = [centre[0] + r * Math.cos(midAngle), centre[1] + r * Math.sin(midAngle)];
  return [{ type: 'arc', x1: a[0], y1: a[1], xm: mid[0], ym: mid[1], x2: c[0], y2: c[1] }];
}
