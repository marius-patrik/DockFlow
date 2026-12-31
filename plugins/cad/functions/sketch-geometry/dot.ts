import type { SketchPoint } from './part-01';

export const dot = (a: SketchPoint, b: SketchPoint) => a[0] * b[0] + a[1] * b[1];
