import type { SketchPoint } from './sketch-dimensions';

export const dist = (a: SketchPoint, b: SketchPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]);
