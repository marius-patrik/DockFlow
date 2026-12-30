import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function mapSlide(
  deck: SlideDeck,
  index: number,
  fn: (s: SlideDeck['slides'][number]) => SlideDeck['slides'][number],
): SlideDeck {
  return { ...deck, slides: deck.slides.map((s, i) => (i === index ? fn(s) : s)) };
}
