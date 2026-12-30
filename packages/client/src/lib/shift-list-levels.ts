import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { lineLevel } from './line-level';

/** Promote (delta -1) or demote (delta +1) the given lines, clamped 0-8. */
export function shiftListLevels(shape: SlideShape, lineIndexes: number[], delta: 1 | -1): number[] {
  const count = shape.text.split('\n').length;
  const levels = Array.from({ length: count }, (_, i) => lineLevel(shape, i));
  for (const i of lineIndexes) {
    if (i >= 0 && i < count) levels[i] = Math.min(8, Math.max(0, (levels[i] ?? 0) + delta));
  }
  return levels;
}
