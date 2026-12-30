import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function isInk(shape: SlideShape): boolean {
  return shape.kind === 'ink' && shape.inkPoints.length > 0;
}
