import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { circleThrough } from './circle-through';
import { line } from './line';
import type { SketchPoint } from './part-01';
import { perp } from './perp';
import { scalePt } from './scale-pt';
import { sub } from './sub';
import { unit } from './unit';

export function offsetEntities(
  entities: CadSketchEntity[],
  distance: number,
  flip = false,
): CadSketchEntity[] {
  const d = flip ? -distance : distance;
  return entities.flatMap((e): CadSketchEntity[] => {
    if (e.type === 'circle') return e.r + d > 0 ? [{ ...e, r: e.r + d }] : [];
    if (e.type === 'line') {
      const n = scalePt(unit(perp(sub([e.x2, e.y2], [e.x1, e.y1]))), d);
      return [line(add([e.x1, e.y1], n), add([e.x2, e.y2], n))];
    }
    const circ = circleThrough([e.x1, e.y1], [e.xm, e.ym], [e.x2, e.y2]);
    if (!circ || circ.r + d <= 0) return [];
    const centre: SketchPoint = [circ.cx, circ.cy];
    const at = (p: SketchPoint) => add(centre, scalePt(unit(sub(p, centre)), circ.r + d));
    const [s, m, end] = [at([e.x1, e.y1]), at([e.xm, e.ym]), at([e.x2, e.y2])];
    return [{ type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: end[0], y2: end[1] }];
  });
}
