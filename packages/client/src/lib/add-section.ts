import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Add a section starting before the given slide: that slide and the
 * following slides of its old section join the new section. */
export function addSection(deck: SlideDeck, beforeIndex: number, name: string): SlideDeck {
  const clean = name.trim().slice(0, 100) || 'Untitled Section';
  const old = deck.slides[beforeIndex]?.section ?? '';
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i >= beforeIndex && slide.section === old ? { ...slide, section: clean } : slide,
    ),
  };
}
