import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { dot } from './dot';
import { line } from './line';
import type { SketchPoint } from './part-01';
import { scalePt } from './scale-pt';
import { sub } from './sub';
import { unit } from './unit';

/** Fillet the corner where two lines meet; returns trimmed lines + arc. */
export function filletCorner(
  a: CadSketchEntity,
  b: CadSketchEntity,
  radius: number,
): CadSketchEntity[] {
  if (a.type !== 'line' || b.type !== 'line' || radius <= 0) return [a, b];
  const corner: SketchPoint = [a.x2, a.y2];
  const dirA = unit(sub([a.x1, a.y1], corner));
  const dirB = unit(sub([b.x2, b.y2], corner));
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(dirA, dirB))));
  if (angle < 1e-6 || Math.abs(angle - Math.PI) < 1e-6) return [a, b];
  const tangentDist = radius / Math.tan(angle / 2);
  const tA = add(corner, scalePt(dirA, tangentDist));
  const tB = add(corner, scalePt(dirB, tangentDist));
  const bisector = unit(add(dirA, dirB));
  const centre = add(corner, scalePt(bisector, radius / Math.sin(angle / 2)));
  const mid = add(centre, scalePt(unit(sub(corner, centre)), radius));
  return [
    line([a.x1, a.y1], tA),
    { type: 'arc', x1: tA[0], y1: tA[1], xm: mid[0], ym: mid[1], x2: tB[0], y2: tB[1] },
    line(tB, [b.x2, b.y2]),
  ];
}
