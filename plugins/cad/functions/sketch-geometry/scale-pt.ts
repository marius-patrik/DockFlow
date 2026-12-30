import type { SketchPoint } from './part-01';

export const scalePt = (a: SketchPoint, k: number): SketchPoint => [a[0] * k, a[1] * k];
