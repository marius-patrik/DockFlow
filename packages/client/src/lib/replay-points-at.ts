import type { InkPoint } from '@dockflow/plugin-slide/functions/slide-ink';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function replayPointsAt(shape: SlideShape, atMs: number): InkPoint[] {
  return shape.inkPoints.filter((p) => p.t <= atMs);
}
