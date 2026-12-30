import { bsplineKnots } from './bspline-knots';
import type { Direction } from './evaluate-surface';

export function direction(
  count: number,
  order: number,
  cyclic: boolean,
  endpoint: boolean,
): Direction {
  const degree = Math.max(1, Math.min(order - 1, count - 1));
  const control = Array.from({ length: cyclic ? count + degree : count }, (_, i) => i % count);
  const knots = bsplineKnots(control.length, degree, cyclic, endpoint);
  return {
    degree,
    knots,
    start: knots[degree] as number,
    end: knots[control.length] as number,
    control,
    segments: cyclic ? count : count - 1,
  };
}
