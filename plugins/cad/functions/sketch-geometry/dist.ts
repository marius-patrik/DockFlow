import { len } from './len';
import type { SketchPoint } from './part-01';
import { sub } from './sub';

export const dist = (a: SketchPoint, b: SketchPoint) => len(sub(a, b));
