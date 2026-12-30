import type { SketchPoint } from './part-01';

export const keyOf = (p: SketchPoint) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`;
