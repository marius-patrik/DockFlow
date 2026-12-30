import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { type GrayscaleSetting } from '@dockflow/plugin-slide/functions/slide-view';

export function setShapeGrayscale(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  setting: GrayscaleSetting,
): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i !== slideIndex
        ? slide
        : {
            ...slide,
            shapes: slide.shapes.map((sh) =>
              sh.id === shapeId ? { ...sh, grayscaleSetting: setting } : sh,
            ),
          },
    ),
  };
}
