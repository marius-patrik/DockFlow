import type { Rect } from './artboard-view';
import { boundingBoxHandles } from './bounding-box-handles';
import type { Vec } from './model';

/** Moving points for an object drag: bounds corners, edge midpoints, centre. */
export function boundsMovingPoints(bounds: Rect): Vec[] {
  return [
    ...boundingBoxHandles(bounds).map((h) => h.point),
    { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
  ];
}
