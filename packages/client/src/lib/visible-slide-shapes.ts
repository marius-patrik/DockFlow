import type { Slide, SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function visibleSlideShapes(slide: Slide): SlideShape[] {
  return slide.hideBackgroundGraphics
    ? slide.shapes.filter((s) => !s.backgroundGraphic)
    : slide.shapes;
}
