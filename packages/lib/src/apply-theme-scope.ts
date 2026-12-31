import { applyThemeToDeck } from '@dockflow/lib/apply-theme-to-deck';
import type { SlideDeck, SlideTheme } from '@dockflow/lib/slide/slide-model';
import { makeTheme } from '@dockflow/lib/slide-design-make-theme';

/** Apply a theme to all slides (clears overrides) or selected slides only. */
export function applyThemeScope(
  deck: SlideDeck,
  theme: SlideTheme,
  slideIds: string[] | null,
): SlideDeck {
  const full = makeTheme(theme);
  if (!slideIds) {
    const applied = applyThemeToDeck(deck, full);
    return {
      ...applied,
      slides: applied.slides.map((s) => ({
        ...s,
        themeOverride: null,
        backgroundFill: { ...s.backgroundFill, kind: 'solid' as const, color: full.background },
      })),
    };
  }
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      slideIds.includes(slide.id)
        ? {
            ...slide,
            themeOverride: full,
            background: full.background,
            backgroundFill: {
              ...slide.backgroundFill,
              kind: 'solid' as const,
              color: full.background,
            },
            shapes: slide.shapes.map((s) =>
              s.role === 'title' || s.role === 'body'
                ? {
                    ...s,
                    color: full.text,
                    fontFamily: s.role === 'title' ? full.headingFont : full.bodyFont,
                  }
                : s,
            ),
          }
        : slide,
    ),
  };
}
