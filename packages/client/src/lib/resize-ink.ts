import { inkBounds } from './ink-bounds';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function resizeInk(shape: SlideShape, w: number, h: number): SlideShape {
  const b = inkBounds(shape.inkPoints);
  const sx = b.w > 0 ? w / b.w : 1;
  const sy = b.h > 0 ? h / b.h : 1;
  const inkPoints = shape.inkPoints.map((p) => ({
    ...p,
    x: b.x + (p.x - b.x) * sx,
    y: b.y + (p.y - b.y) * sy,
  }));
  return { ...shape, ...inkBounds(inkPoints), inkPoints };
}
