import type { Point } from './board-graphics-types';
import { clamp } from './clamp';

export const point = (value: unknown): Point =>
  Array.isArray(value) && value.length >= 2
    ? [clamp(Number(value[0]) || 0, -10000, 10000), clamp(Number(value[1]) || 0, -10000, 10000)]
    : [0, 0];
