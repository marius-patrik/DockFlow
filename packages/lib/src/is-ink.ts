import type { SlideShape } from '@dockflow/lib/slide/slide-model';

export function isInk(shape: SlideShape): boolean {
  return shape.kind === 'ink' && shape.inkPoints.length > 0;
}
