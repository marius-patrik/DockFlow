import { applyBackgroundFill } from '@dockflow/lib/apply-background-fill';
import { applyColorVariant } from '@dockflow/lib/apply-color-variant';
import { applyLayoutToSlide } from '@dockflow/lib/apply-layout-to-slide';
import { applyThemeScope } from '@dockflow/lib/apply-theme-scope';
import { backgroundStyleFill } from '@dockflow/lib/background-style-fill';
import { DESIGN_THEMES, type DesignIdea } from '@dockflow/lib/slide/slide-design';
import type { SlideDeck, SlideLayout } from '@dockflow/lib/slide/slide-model';

export function applyDesignIdea(deck: SlideDeck, slideIndex: number, idea: DesignIdea): SlideDeck {
  const slide = deck.slides[slideIndex];
  if (!slide) return deck;
  if (idea.kind === 'layout' && idea.layout)
    return {
      ...deck,
      slides: deck.slides.map((s, i) =>
        i === slideIndex ? applyLayoutToSlide(s, idea.layout as SlideLayout, deck) : s,
      ),
    };
  if (idea.kind === 'theme' && idea.themeName) {
    const theme = DESIGN_THEMES.find((t) => t.name === idea.themeName);
    return theme ? applyThemeScope(deck, theme, null) : deck;
  }
  if (idea.kind === 'background' && idea.backgroundStyleId)
    return applyBackgroundFill(deck, backgroundStyleFill(deck.theme, idea.backgroundStyleId), [
      slide.id,
    ]);
  if (idea.kind === 'variant' && idea.colorVariantId)
    return applyThemeScope(deck, applyColorVariant(deck.theme, idea.colorVariantId), null);
  return deck;
}
