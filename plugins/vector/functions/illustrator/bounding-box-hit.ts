import type { Rect } from './artboard-view';
import { boundingBoxHandles } from './bounding-box-handles';
import type { Vec } from './model';
import type { BoundsHandle } from './selection-transform';

/**
 * Bounding-box hit zones: a resize handle within tolerance, `'rotate'`
 * just outside a corner (beyond the handle, within the rotate ring),
 * or null.
 */
export function boundingBoxHit(
  bounds: Rect,
  point: Vec,
  tolerance: number,
): BoundsHandle | 'rotate' | null {
  for (const { handle, point: handlePoint } of boundingBoxHandles(bounds)) {
    if (Math.hypot(point.x - handlePoint.x, point.y - handlePoint.y) <= tolerance) return handle;
  }
  const outsideX =
    point.x < bounds.x - tolerance * 0.5 || point.x > bounds.x + bounds.width + tolerance * 0.5;
  const outsideY =
    point.y < bounds.y - tolerance * 0.5 || point.y > bounds.y + bounds.height + tolerance * 0.5;
  if (outsideX && outsideY) {
    const corners = [
      { x: bounds.x, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
      { x: bounds.x, y: bounds.y + bounds.height },
    ];
    if (corners.some((c) => Math.hypot(point.x - c.x, point.y - c.y) <= tolerance * 3))
      return 'rotate';
  }
  return null;
}
