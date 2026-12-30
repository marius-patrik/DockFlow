import type { CadSketchEntity } from '../../cad-types';
import type { SketchPoint } from './part-01';

export const line = (a: SketchPoint, b: SketchPoint): CadSketchEntity => ({
  type: 'line',
  x1: a[0],
  y1: a[1],
  x2: b[0],
  y2: b[1],
});
