import type { Rect } from './artboard-view';
import type { Vec } from './model';
import type { BoundsHandle } from './selection-transform';

export function boundingBoxHandles(bounds: Rect): { handle: BoundsHandle; point: Vec }[] {
  const { x, y, width: w, height: h } = bounds;
  return [
    { handle: 'nw', point: { x, y } },
    { handle: 'n', point: { x: x + w / 2, y } },
    { handle: 'ne', point: { x: x + w, y } },
    { handle: 'e', point: { x: x + w, y: y + h / 2 } },
    { handle: 'se', point: { x: x + w, y: y + h } },
    { handle: 's', point: { x: x + w / 2, y: y + h } },
    { handle: 'sw', point: { x, y: y + h } },
    { handle: 'w', point: { x, y: y + h / 2 } },
  ];
}
