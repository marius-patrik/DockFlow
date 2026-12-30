import type { CadSketchEntity } from '../../cad-types';
import { line } from './line';
import type { SketchPoint } from './part-01';

export const mapEntity = (
  e: CadSketchEntity,
  f: (p: SketchPoint) => SketchPoint,
): CadSketchEntity => {
  if (e.type === 'circle') {
    const c = f([e.cx, e.cy]);
    return { type: 'circle', cx: c[0], cy: c[1], r: e.r };
  }
  const [s, end] = [f([e.x1, e.y1]), f([e.x2, e.y2])];
  if (e.type === 'arc') {
    const m = f([e.xm, e.ym]);
    return { type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: end[0], y2: end[1] };
  }
  return line(s, end);
};
