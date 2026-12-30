import type { SlideAnimationEntry } from '../slide-model';
import { pathPointsOf } from './path-points-of';

export function motionPathLengthIn(entry: SlideAnimationEntry): number {
  const points = pathPointsOf(entry);
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1] as { x: number; y: number };
    const b = points[i] as { x: number; y: number };
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (entry.pathClosed && points.length > 2) {
    const a = points[points.length - 1] as { x: number; y: number };
    const b = points[0] as { x: number; y: number };
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}
