import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function removeCustomShow(deck: SlideDeck, name: string): SlideDeck {
  return { ...deck, customShows: deck.customShows.filter((c) => c.name !== name) };
}
