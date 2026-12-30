import type { InkPoint } from '@dockflow/plugin-slide/functions/slide-ink';
import { inkBounds } from './ink-bounds';

export function isClosedStroke(points: InkPoint[]): boolean {
  if (points.length < 3) return false;
  const b = inkBounds(points);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return Math.hypot(last.x - first.x, last.y - first.y) < Math.hypot(b.w, b.h) * 0.2;
}
