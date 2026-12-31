import type { SketchPoint } from './part-01';

export const cross = (a: SketchPoint, b: SketchPoint) => a[0] * b[1] - a[1] * b[0];
