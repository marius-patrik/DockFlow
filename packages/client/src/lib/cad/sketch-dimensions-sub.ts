import type { SketchPoint } from './sketch-dimensions';

export const sub = (a: SketchPoint, b: SketchPoint): SketchPoint => [a[0] - b[0], a[1] - b[1]];
