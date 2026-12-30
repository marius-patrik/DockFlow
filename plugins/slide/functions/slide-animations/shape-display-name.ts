import type { SlideShape } from '../slide-model';

export function shapeDisplayName(shape: SlideShape): string {
  return shape.name || shape.text.split('\n')[0]?.slice(0, 40) || shape.kind;
}
