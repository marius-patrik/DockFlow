import type { Vec } from '../model';
import type { Matrix } from './svg-types';

export const apply = (m: Matrix, v: Vec): Vec => ({
  x: m[0] * v.x + m[2] * v.y + m[4],
  y: m[1] * v.x + m[3] * v.y + m[5],
});
