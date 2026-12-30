import type { Vec } from './solve-sketch';

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
