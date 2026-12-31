import { add } from './add';
import type { Vec3 } from './form-types';
import { scale } from './scale';

export const centroid = (points: Vec3[]): Vec3 =>
  points.length === 0
    ? [0, 0, 0]
    : scale(
        points.reduce<Vec3>((acc, p) => add(acc, p), [0, 0, 0]),
        1 / points.length,
      );
