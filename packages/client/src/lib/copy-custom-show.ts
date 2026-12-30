import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function copyCustomShow(deck: SlideDeck, name: string): SlideDeck {
  const show = deck.customShows.find((c) => c.name === name);
  if (!show) return deck;
  let copy = `${name} copy`;
  let n = 2;
  while (deck.customShows.some((c) => c.name === copy)) copy = `${name} copy ${n++}`;
  return {
    ...deck,
    customShows: [...deck.customShows, { name: copy, slideIds: [...show.slideIds] }],
  };
}
