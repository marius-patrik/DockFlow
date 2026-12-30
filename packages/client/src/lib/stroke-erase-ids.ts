import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { inkHitDistance } from './ink-hit-distance';
import { isInk } from './is-ink';

/** Stroke eraser: ids of ink shapes touched within radius. */
export function strokeEraseIds(
  shapes: SlideShape[],
  x: number,
  y: number,
  radiusIn = 0.15,
): string[] {
  return shapes.filter((s) => isInk(s) && inkHitDistance(s, x, y) <= radiusIn).map((s) => s.id);
}
