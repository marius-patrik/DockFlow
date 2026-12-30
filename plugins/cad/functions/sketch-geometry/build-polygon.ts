import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { buildLineChain } from './build-line-chain';
import { dist } from './dist';
import { len } from './len';
import type { SketchPoint } from './part-01';
import { perp } from './perp';
import { scalePt } from './scale-pt';
import { sub } from './sub';
import { unit } from './unit';

export function buildPolygon(
  mode: 'circumscribed' | 'inscribed' | 'edge',
  sides: number,
  a: SketchPoint,
  b: SketchPoint,
): CadSketchEntity[] {
  const n = Math.max(3, Math.min(64, Math.round(sides)));
  if (mode === 'edge') {
    // a→b is one edge; centre at apothem distance left of the edge
    const edge = sub(b, a);
    const apothem = len(edge) / (2 * Math.tan(Math.PI / n));
    const centre = add(scalePt(add(a, b), 0.5), scalePt(unit(perp(edge)), apothem));
    const startAngle = Math.atan2(a[1] - centre[1], a[0] - centre[0]);
    const r = dist(centre, a);
    const pts = Array.from({ length: n }, (_, i) => {
      const ang = startAngle + (i * 2 * Math.PI) / n;
      return [centre[0] + r * Math.cos(ang), centre[1] + r * Math.sin(ang)] as SketchPoint;
    });
    return buildLineChain(pts, true);
  }
  const given = dist(a, b);
  const r = mode === 'inscribed' ? given : given / Math.cos(Math.PI / n);
  const startAngle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const pts = Array.from({ length: n }, (_, i) => {
    const ang = startAngle + (i * 2 * Math.PI) / n;
    return [a[0] + r * Math.cos(ang), a[1] + r * Math.sin(ang)] as SketchPoint;
  });
  return buildLineChain(pts, true);
}
