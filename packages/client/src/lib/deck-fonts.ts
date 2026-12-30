import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function deckFonts(deck: SlideDeck): string[] {
  const fonts = new Set<string>([deck.theme.headingFont, deck.theme.bodyFont]);
  for (const slide of deck.slides)
    for (const shape of slide.shapes) if (shape.text) fonts.add(shape.fontFamily);
  return [...fonts].sort((a, b) => a.localeCompare(b));
}
