import type { Vec } from './solve-sketch';

export const cross = (a: Vec, b: Vec) => a[0] * b[1] - a[1] * b[0];
