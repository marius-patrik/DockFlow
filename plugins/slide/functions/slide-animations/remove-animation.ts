import type { Slide } from '../slide-model';
import { effectiveAnimations } from './effective-animations';
import { mapShape } from './map-shape';
import { withAnimations } from './with-animations';

export function removeAnimation(slide: Slide, shapeId: string, entryId: string): Slide {
  return mapShape(slide, shapeId, (s) =>
    withAnimations(
      s,
      effectiveAnimations(s).filter((a) => a.id !== entryId),
    ),
  );
}
