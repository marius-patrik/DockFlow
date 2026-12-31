import type { GradientBounds } from './gradients';
import type { GradientPaint, Vec } from './model';

/** Resolved annotator endpoints in document coordinates. */
export function gradientVector(
  paint: GradientPaint,
  bounds: GradientBounds,
): { start: Vec; end: Vec } {
  if (paint.vector) {
    return {
      start: {
        x: bounds.x + paint.vector.x1 * bounds.width,
        y: bounds.y + paint.vector.y1 * bounds.height,
      },
      end: {
        x: bounds.x + paint.vector.x2 * bounds.width,
        y: bounds.y + paint.vector.y2 * bounds.height,
      },
    };
  }
  const rad = (paint.angle * Math.PI) / 180;
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const extent =
    (Math.abs(bounds.width * Math.cos(rad)) + Math.abs(bounds.height * Math.sin(rad))) / 2 || 1;
  return {
    start: { x: cx - Math.cos(rad) * extent, y: cy - Math.sin(rad) * extent },
    end: { x: cx + Math.cos(rad) * extent, y: cy + Math.sin(rad) * extent },
  };
}
