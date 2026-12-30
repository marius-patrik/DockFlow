import type { Slide } from '../slide-model';
import { effectiveAnimations } from './effective-animations';
import { mapShape } from './map-shape';
import { newAnimationEntry } from './new-animation-entry';
import type { AnimationCategory } from './part-01';
import { withAnimations } from './with-animations';

export function addAnimation(
  slide: Slide,
  shapeId: string,
  category: AnimationCategory,
  effect: string,
): Slide {
  return mapShape(slide, shapeId, (s) =>
    withAnimations(s, [...effectiveAnimations(s), newAnimationEntry(category, effect)]),
  );
}
