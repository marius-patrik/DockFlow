import type { Point } from './routing-types';

export const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
