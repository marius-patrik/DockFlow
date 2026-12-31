import { backgroundMirrorColor } from '@dockflow/lib/background-mirror-color';
import {
  type SlideBackgroundFill,
  type SlideDeck,
  slideBackgroundFillSchema,
} from '@dockflow/lib/slide/slide-model';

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
