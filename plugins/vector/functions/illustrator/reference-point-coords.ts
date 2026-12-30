import type { Rect } from './artboard-view';
import type { Vec } from './model';
import type { ReferencePoint } from './transform-system';

export function referencePointCoords(bounds: Rect, point: ReferencePoint): Vec {
  const col = point % 3;
  const row = Math.floor(point / 3);
  return {
    x: bounds.x + (bounds.width * col) / 2,
    y: bounds.y + (bounds.height * row) / 2,
  };
}
