import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { line } from './line';
import type { SketchPoint } from './part-01';
import { scalePt } from './scale-pt';
import { sub } from './sub';
import { unit } from './unit';

/** Chamfer the corner where two lines meet (distance / distance). */
export function chamferCorner(
  a: CadSketchEntity,
  b: CadSketchEntity,
  distA: number,
  distB: number,
): CadSketchEntity[] {
  if (a.type !== 'line' || b.type !== 'line') return [a, b];
  const corner: SketchPoint = [a.x2, a.y2];
  const tA = add(corner, scalePt(unit(sub([a.x1, a.y1], corner)), distA));
  const tB = add(corner, scalePt(unit(sub([b.x2, b.y2], corner)), distB));
  return [line([a.x1, a.y1], tA), line(tA, tB), line(tB, [b.x2, b.y2])];
}
