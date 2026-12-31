import type { Vec } from './solve-sketch';

export const norm = (a: Vec) => Math.hypot(a[0], a[1]);
