import type { Vec } from './solve-sketch';

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];
