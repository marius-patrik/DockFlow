import type { CanvasPoint, CoordinateReadout } from './schematic-canvas';
import { finite } from './schematic-canvas-finite';

export function coordinateReadout(
  point: CanvasPoint,
  relativeOrigin: CanvasPoint = { x: 0, y: 0 },
): CoordinateReadout {
  const relative = { x: point.x - relativeOrigin.x, y: point.y - relativeOrigin.y };
  return {
    absolute: { x: finite(point.x), y: finite(point.y) },
    relativeOrigin: { x: finite(relativeOrigin.x), y: finite(relativeOrigin.y) },
    relative,
    distanceMm: Math.hypot(relative.x, relative.y),
  };
}
