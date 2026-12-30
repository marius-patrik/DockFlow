import {
  type SlideBackgroundFill,
  type SlideDeck,
  slideBackgroundFillSchema,
} from '@dockflow/plugin-slide/functions/slide-model';
import { backgroundMirrorColor } from './background-mirror-color';

export function applyBackgroundFill(
  deck: SlideDeck,
  fill: SlideBackgroundFill,
  slideIds: string[] | null,
): SlideDeck {
  const parsed = slideBackgroundFillSchema.parse(fill);
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      !slideIds || slideIds.includes(slide.id)
        ? { ...slide, backgroundFill: parsed, background: backgroundMirrorColor(parsed) }
        : slide,
    ),
  };
}
