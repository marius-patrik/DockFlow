import type { SketchPoint } from './part-01';

export const len = (a: SketchPoint) => Math.hypot(a[0], a[1]);
