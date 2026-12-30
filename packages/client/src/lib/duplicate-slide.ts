import { newSlideId, type Slide } from './slide-model';

export function duplicateSlide(slide: Slide): Slide {
  return {
    ...slide,
    id: newSlideId(),
    shapes: slide.shapes.map((s) => ({ ...s, id: newSlideId() })),
  };
}
