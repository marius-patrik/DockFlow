import { dist } from './dist';
import type { Point } from './routing-types';

export const pathLength = (points: Point[]) =>
  points.slice(1).reduce((sum, point, i) => sum + dist(points[i] as Point, point), 0);
