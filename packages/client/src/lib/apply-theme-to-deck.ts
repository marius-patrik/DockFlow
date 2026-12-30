import type { SlideDeck, SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';

/** Apply a theme deck-wide: backgrounds, placeholder text colour/fonts,
 * and the accent fill of section bands. Free shapes keep their colours. */
export function applyThemeToDeck(deck: SlideDeck, theme: SlideTheme): SlideDeck {
  return {
    ...deck,
    theme,
    slides: deck.slides.map((slide) => ({
      ...slide,
      background: theme.background,
      shapes: slide.shapes.map((s) =>
        s.role === 'title' || s.role === 'body'
          ? {
              ...s,
              color: slide.layout === 'section' && s.role === 'title' ? '#ffffff' : theme.text,
              fontFamily: s.role === 'title' ? theme.headingFont : theme.bodyFont,
            }
          : s.name === 'Section band'
            ? { ...s, fill: theme.accent }
            : s,
      ),
    })),
  };
}
