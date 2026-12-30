import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function removeSection(deck: SlideDeck, name: string, removeSlides: boolean): SlideDeck {
  const inSection = (section: string) => (section || 'Default Section') === name;
  if (!removeSlides) {
    return {
      ...deck,
      slides: deck.slides.map((slide) =>
        inSection(slide.section) ? { ...slide, section: '' } : slide,
      ),
    };
  }
  const kept = deck.slides.filter((slide) => !inSection(slide.section));
  return kept.length ? { ...deck, slides: kept } : deck;
}
