import { add } from './evaluate-curve-add';
import { lerp } from './evaluate-curve-lerp';
import { scale } from './evaluate-curve-scale';
import { sub } from './evaluate-curve-sub';
import type { BlenderCurvePoint, BlenderSpline, Vec3 } from './scene-types';

/** Effective Bézier handles for a point: stored handles for
 * free/aligned, toward neighbours for vector, Catmull-Rom-style
 * auto handles (one third of the neighbour span) for auto. */
export function handlesOf(spline: BlenderSpline, index: number): { left: Vec3; right: Vec3 } {
  const points = spline.points;
  const current = points[index] as BlenderCurvePoint;
  const prev = points[(index - 1 + points.length) % points.length] as BlenderCurvePoint;
  const next = points[(index + 1) % points.length] as BlenderCurvePoint;
  const hasPrev = spline.cyclic || index > 0;
  const hasNext = spline.cyclic || index < points.length - 1;
  switch (current.handleType) {
    case 'vector':
      return {
        left: hasPrev ? lerp(current.co, prev.co, 1 / 3) : current.co,
        right: hasNext ? lerp(current.co, next.co, 1 / 3) : current.co,
      };
    case 'free':
    case 'aligned':
      return {
        left: current.handleLeft ?? current.co,
        right: current.handleRight ?? current.co,
      };
    case 'auto': {
      const span = sub(hasNext ? next.co : current.co, hasPrev ? prev.co : current.co);
      const offset = scale(span, 1 / 6);
      return { left: sub(current.co, offset), right: add(current.co, offset) };
    }
  }
}
