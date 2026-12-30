import type { Vec } from './model';
import type { Matrix } from './path-ops';

export const applyMatrix = (m: Matrix, p: Vec): Vec => ({
  x: m.a * p.x + m.c * p.y + m.e,
  y: m.b * p.x + m.d * p.y + m.f,
});
