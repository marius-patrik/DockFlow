import type { InkPoint } from '@dockflow/plugin-slide/functions/slide-ink';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { inkBounds } from './ink-bounds';

/** Point eraser: remove points within radius, splitting the stroke into
 * the surviving runs (each a new ink shape, or [] when fully erased). */
export function pointErase(shape: SlideShape, x: number, y: number, radiusIn = 0.12): SlideShape[] {
  const runs: InkPoint[][] = [];
  let run: InkPoint[] = [];
  for (const p of shape.inkPoints) {
    if (Math.hypot(p.x - x, p.y - y) <= radiusIn) {
      if (run.length > 1) runs.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length > 1) runs.push(run);
  if (runs.length === 1 && (runs[0] ?? '').length === shape.inkPoints.length) return [shape];
  return runs.map((pts, i) => ({
    ...shape,
    id: i === 0 ? shape.id : `${shape.id}-${i}-${Math.random().toString(36).slice(2, 7)}`,
    ...inkBounds(pts),
    inkPoints: pts,
    inkClosed: false,
  }));
}
