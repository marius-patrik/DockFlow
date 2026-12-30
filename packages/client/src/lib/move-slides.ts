import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Move a block of slides (thumbnail multi-select drag) preserving order. */
export function moveSlides(deck: SlideDeck, indexes: number[], target: number): SlideDeck {
  const moving = [...new Set(indexes)].sort((a, b) => a - b);
  if (moving.length === 0) return deck;
  const block = moving
    .map((i) => deck.slides[i])
    .filter((slide): slide is NonNullable<(typeof deck.slides)[number]> => slide !== undefined);
  const rest = deck.slides.filter((_, i) => !moving.includes(i));
  const before = moving.filter((i) => i < target).length;
  const insertAt = Math.min(Math.max(0, target - before), rest.length);
  return {
    ...deck,
    slides: [...rest.slice(0, insertAt), ...block, ...rest.slice(insertAt)],
  };
}
