import type { SlideDeck } from '../slide-model';

export function deckBookmarks(deck: SlideDeck): Array<{ name: string; slideIndex: number }> {
  return deck.slides
    .map((slide, slideIndex) => ({ name: slide.bookmark, slideIndex }))
    .filter((entry) => entry.name.trim() !== '');
}
