import type { Vec } from './model';
import type { Matrix } from './path-ops';
import { scaleMatrix } from './scale-matrix';

export const reflectMatrix = (axis: 'horizontal' | 'vertical', pivot: Vec): Matrix =>
  scaleMatrix(axis === 'horizontal' ? -1 : 1, axis === 'vertical' ? -1 : 1, pivot);
