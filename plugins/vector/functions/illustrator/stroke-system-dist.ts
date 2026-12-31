import type { Vec } from './model';

export const dist = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y);
