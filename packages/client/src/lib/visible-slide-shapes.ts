import type { Slide, SlideShape } from './slide-model';

export function visibleSlideShapes(slide: Slide): SlideShape[] {
  return slide.hideBackgroundGraphics
    ? slide.shapes.filter((s) => !s.backgroundGraphic)
    : slide.shapes;
}
