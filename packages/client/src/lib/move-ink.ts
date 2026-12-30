import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { inkBounds } from './ink-bounds';

export function moveInk(shape: SlideShape, dx: number, dy: number): SlideShape {
  const inkPoints = shape.inkPoints.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
  return { ...shape, ...inkBounds(inkPoints), inkPoints };
}
