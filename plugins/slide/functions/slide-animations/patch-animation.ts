import type { Slide, SlideAnimationEntry } from '../slide-model';
import { effectiveAnimations } from './effective-animations';
import { mapShape } from './map-shape';
import { normalizeAnimationEntry } from './normalize-animation-entry';
import { withAnimations } from './with-animations';

export function patchAnimation(
  slide: Slide,
  shapeId: string,
  entryId: string,
  patch: Partial<SlideAnimationEntry>,
): Slide {
  return mapShape(slide, shapeId, (s) =>
    withAnimations(
      s,
      effectiveAnimations(s).map((a) =>
        a.id === entryId ? normalizeAnimationEntry({ ...a, ...patch, id: a.id }) : a,
      ),
    ),
  );
}
