import type { Slide } from '../slide-model';
import { defaultPathPoints } from './default-path-points';
import { effectiveAnimations } from './effective-animations';
import { mapShape } from './map-shape';
import { normalizeAnimationEntry } from './normalize-animation-entry';
import type { AnimationCategory } from './part-01';
import { withAnimations } from './with-animations';

/** Change effect preserving timing/options. */
export function changeAnimation(
  slide: Slide,
  shapeId: string,
  entryId: string,
  category: AnimationCategory,
  effect: string,
): Slide {
  return mapShape(slide, shapeId, (s) =>
    withAnimations(
      s,
      effectiveAnimations(s).map((a) =>
        a.id === entryId
          ? normalizeAnimationEntry({
              ...a,
              category,
              effect,
              pathKind: category === 'path' ? effect : '',
              pathPoints:
                category === 'path' && a.pathPoints.length === 0
                  ? defaultPathPoints(effect)
                  : a.pathPoints,
            })
          : a,
      ),
    ),
  );
}
