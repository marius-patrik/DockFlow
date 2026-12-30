import type { CadSketchEntity } from '../../cad-types';
import { circleThrough } from './circle-through';
import { dist } from './dist';
import type { SketchPoint } from './part-01';

export function entityLength(e: CadSketchEntity): number {
  if (e.type === 'circle') return 2 * Math.PI * e.r;
  if (e.type === 'line') return dist([e.x1, e.y1], [e.x2, e.y2]);
  const c = circleThrough([e.x1, e.y1], [e.xm, e.ym], [e.x2, e.y2]);
  if (!c) return dist([e.x1, e.y1], [e.xm, e.ym]) + dist([e.xm, e.ym], [e.x2, e.y2]);
  const a = (p: SketchPoint) => Math.atan2(p[1] - c.cy, p[0] - c.cx);
  let sweep = Math.abs(a([e.x2, e.y2]) - a([e.x1, e.y1]));
  const midSweep = Math.abs(a([e.xm, e.ym]) - a([e.x1, e.y1]));
  if (midSweep > sweep) sweep = 2 * Math.PI - sweep;
  return c.r * sweep;
}
