import type { InkPoint } from '@dockflow/plugin-slide/functions/slide-ink';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { isInk } from './is-ink';
import { pointInPolygon } from './point-in-polygon';

/** Lasso: ink shapes whose centre (or any point) falls inside the loop. */
export function lassoSelectIds(shapes: SlideShape[], loop: InkPoint[]): string[] {
  if (loop.length < 3) return [];
  return shapes
    .filter((s) => isInk(s) && s.inkPoints.some((p) => pointInPolygon(p.x, p.y, loop)))
    .map((s) => s.id);
}
