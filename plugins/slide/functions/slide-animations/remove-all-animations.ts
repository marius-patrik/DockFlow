import type { Slide } from '../slide-model';
import { withAnimations } from './with-animations';

export function removeAllAnimations(slide: Slide, shapeId?: string): Slide {
  return {
    ...slide,
    shapes: slide.shapes.map((s) =>
      shapeId === undefined || s.id === shapeId ? withAnimations(s, []) : s,
    ),
  };
}
