import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function lineLevel(shape: SlideShape, index: number): number {
  return Math.min(8, Math.max(0, shape.listLevels[index] ?? 0));
}
