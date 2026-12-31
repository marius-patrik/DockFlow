import type { GradientBounds } from './gradients';
import type { GradientPaint, Vec } from './model';
import { setGradientVector } from './set-gradient-vector';

/** Gradient tool (G) drag in document coordinates over object bounds. */
export function applyGradientDrag(
  paint: GradientPaint,
  from: Vec,
  to: Vec,
  bounds: GradientBounds,
): GradientPaint {
  const w = bounds.width || 1;
  const h = bounds.height || 1;
  return setGradientVector(paint, {
    x1: (from.x - bounds.x) / w,
    y1: (from.y - bounds.y) / h,
    x2: (to.x - bounds.x) / w,
    y2: (to.y - bounds.y) / h,
  });
}
