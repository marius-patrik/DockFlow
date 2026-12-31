import type { Slide } from '../slide-model';
import { effectiveAnimations } from './effective-animations';
import { mapShape } from './map-shape';
import { withAnimations } from './with-animations';

/** Animation Painter: copy source object's list onto target. */
export function paintAnimations(slide: Slide, fromShapeId: string, toShapeId: string): Slide {
  const source = slide.shapes.find((s) => s.id === fromShapeId);
  if (!source) return slide;
  const copied = effectiveAnimations(source).map((a, i) => ({
    ...a,
    id: `${toShapeId}-paint-${i}`,
    triggerShapeId: a.triggerShapeId === fromShapeId ? toShapeId : a.triggerShapeId,
  }));
  return mapShape(slide, toShapeId, (s) => withAnimations(s, copied));
}
