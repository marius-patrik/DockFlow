import type { Slide } from '../slide-model';
import { effectiveAnimations } from './effective-animations';
import { mapShape } from './map-shape';
import { withAnimations } from './with-animations';

export function reorderAnimation(
  slide: Slide,
  shapeId: string,
  entryId: string,
  delta: -1 | 1,
): Slide {
  return mapShape(slide, shapeId, (s) => {
    const list = [...effectiveAnimations(s)];
    const index = list.findIndex((a) => a.id === entryId);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) return s;
    const [moved] = list.splice(index, 1);
    if (moved) list.splice(target, 0, moved);
    return withAnimations(s, list);
  });
}
