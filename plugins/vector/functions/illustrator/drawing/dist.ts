import type { Vec } from '../model';

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
