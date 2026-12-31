import type { Vec } from './model';
import type { Matrix } from './path-ops';
import { around } from './path-ops-around';

export const scaleMatrix = (sx: number, sy: number, pivot: Vec): Matrix =>
  around(pivot, { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 });
