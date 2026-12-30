import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { circleThrough } from './circle-through';
import { line } from './line';
import type { SketchPoint } from './part-01';
import { perp } from './perp';
import { scalePt } from './scale-pt';
import { sub } from './sub';
import { unit } from './unit';

export function buildSlot(
  mode: 'centre-to-centre' | 'overall' | 'centre-point' | 'three-point-arc',
  a: SketchPoint,
  b: SketchPoint,
  width: number,
  c?: SketchPoint,
): CadSketchEntity[] {
  const r = width / 2;
  if (mode === 'three-point-arc' && c) {
    // Arc slot: centreline arc a→b→c offset by ±r (sampled arcs)
    const circ = circleThrough(a, b, c);
    if (!circ) return [];
    const centre: SketchPoint = [circ.cx, circ.cy];
    const at = (p: SketchPoint, radius: number): SketchPoint =>
      add(centre, scalePt(unit(sub(p, centre)), radius));
    const arcOf = (radius: number): CadSketchEntity => {
      const [s, m, e] = [at(a, radius), at(b, radius), at(c, radius)];
      return { type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: e[0], y2: e[1] };
    };
    const cap = (p: SketchPoint): CadSketchEntity => {
      const outer = at(p, circ.r + r);
      const inner = at(p, circ.r - r);
      const mid = add(p, scalePt(unit(sub(p, b)), r));
      return {
        type: 'arc',
        x1: outer[0],
        y1: outer[1],
        xm: mid[0],
        ym: mid[1],
        x2: inner[0],
        y2: inner[1],
      };
    };
    return [arcOf(circ.r + r), cap(c), arcOf(circ.r - r), cap(a)];
  }
  let start = a;
  let end = b;
  if (mode === 'overall') {
    const dir = unit(sub(b, a));
    start = add(a, scalePt(dir, r));
    end = sub(b, scalePt(dir, r));
  } else if (mode === 'centre-point') {
    // a = slot centre, b = one end centre
    start = sub(scalePt(a, 2), b);
    end = b;
  }
  const dir = unit(sub(end, start));
  const n = scalePt(perp(dir), r);
  const s1 = add(start, n);
  const e1 = add(end, n);
  const e2 = sub(end, n);
  const s2 = sub(start, n);
  return [
    line(s1, e1),
    {
      type: 'arc',
      x1: e1[0],
      y1: e1[1],
      xm: add(end, scalePt(dir, r))[0],
      ym: add(end, scalePt(dir, r))[1],
      x2: e2[0],
      y2: e2[1],
    },
    line(e2, s2),
    {
      type: 'arc',
      x1: s2[0],
      y1: s2[1],
      xm: sub(start, scalePt(dir, r))[0],
      ym: sub(start, scalePt(dir, r))[1],
      x2: s1[0],
      y2: s1[1],
    },
  ];
}
