import { dist } from './dist';
import type { Point } from './routing-types';

export const samePoint = (a: Point, b: Point, eps = 1e-6) => dist(a, b) <= eps;
