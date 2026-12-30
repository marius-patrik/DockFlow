import type { SlideShape } from './slide-model';

export function isInk(shape: SlideShape): boolean {
  return shape.kind === 'ink' && shape.inkPoints.length > 0;
}
