import {
  type SlideDeck,
  slideBackgroundFillSchema,
} from '@dockflow/plugin-slide/functions/slide-model';
import { applyBackgroundFill } from './apply-background-fill';

export function resetSlideBackground(deck: SlideDeck, slideId: string): SlideDeck {
  const slide = deck.slides.find((s) => s.id === slideId);
  const theme = slide?.themeOverride ?? deck.theme;
  return applyBackgroundFill(
    deck,
    slideBackgroundFillSchema.parse({ kind: 'solid', color: theme.background }),
    [slideId],
  );
}
