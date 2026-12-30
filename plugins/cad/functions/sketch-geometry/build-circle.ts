import type { CadSketchEntity } from '../../cad-types';
import { circleThrough } from './circle-through';
import { dist } from './dist';
import type { SketchPoint } from './part-01';

export function buildCircle(
  mode: 'centre-diameter' | 'two-point' | 'three-point',
  a: SketchPoint,
  b: SketchPoint,
  c?: SketchPoint,
): CadSketchEntity[] {
  if (mode === 'centre-diameter')
    return [{ type: 'circle', cx: a[0], cy: a[1], r: dist(a, b) / 2 }];
  if (mode === 'two-point') {
    const mid: SketchPoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return [{ type: 'circle', cx: mid[0], cy: mid[1], r: dist(a, b) / 2 }];
  }
  const circ = c ? circleThrough(a, b, c) : null;
  return circ ? [{ type: 'circle', ...circ }] : [];
}
