import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { line } from './line';
import type { SketchPoint } from './part-01';
import { scalePt } from './scale-pt';
import { sub } from './sub';

/** Trim a line to [from,to] parameters (0..1, extend allows outside). */
export function trimExtendLine(e: CadSketchEntity, from: number, to: number): CadSketchEntity[] {
  if (e.type !== 'line') return [e];
  const a: SketchPoint = [e.x1, e.y1];
  const dir = sub([e.x2, e.y2], a);
  return [line(add(a, scalePt(dir, from)), add(a, scalePt(dir, to)))];
}
