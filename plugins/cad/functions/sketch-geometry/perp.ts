import type { SketchPoint } from './part-01';

export const perp = (a: SketchPoint): SketchPoint => [-a[1], a[0]];
