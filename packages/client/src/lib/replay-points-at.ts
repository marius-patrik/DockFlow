import type { InkPoint } from './slide-ink';
import type { SlideShape } from './slide-model';

export function replayPointsAt(shape: SlideShape, atMs: number): InkPoint[] {
  return shape.inkPoints.filter((p) => p.t <= atMs);
}
