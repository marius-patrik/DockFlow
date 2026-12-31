import type { MissingFont } from '@dockflow/plugin-slide/functions/slide-font';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { isKnownFont } from './is-known-font';
import { substituteFont } from './substitute-font';

/** Fonts used by the deck that the catalogue cannot render exactly. */
export function missingFonts(deck: SlideDeck): MissingFont[] {
  const counts = new Map<string, number>();
  for (const slide of deck.slides)
    for (const shape of slide.shapes)
      if (shape.text && !isKnownFont(shape.fontFamily))
        counts.set(shape.fontFamily, (counts.get(shape.fontFamily) ?? 0) + 1);
  return [...counts.entries()]
    .map(([family, shapeCount]) => ({ family, substitute: substituteFont(family), shapeCount }))
    .sort((a, b) => a.family.localeCompare(b.family));
}
