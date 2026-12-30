import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function moveSlide(deck: SlideDeck, from: number, to: number): SlideDeck {
  if (from < 0 || from >= deck.slides.length) return deck;
  const target = Math.min(deck.slides.length - 1, Math.max(0, to));
  const slides = [...deck.slides];
  const [moved] = slides.splice(from, 1);
  slides.splice(target, 0, moved!);
  return { ...deck, slides };
}
