import { len } from './len';
import type { SketchPoint } from './part-01';

export const unit = (a: SketchPoint): SketchPoint => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
