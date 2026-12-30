import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function createCustomShow(deck: SlideDeck, name: string, slideIds: string[]): SlideDeck {
  const clean = name.trim() || 'Custom show';
  const valid = slideIds.filter((id) => deck.slides.some((s) => s.id === id));
  return {
    ...deck,
    customShows: [
      ...deck.customShows.filter((c) => c.name !== clean),
      { name: clean, slideIds: valid },
    ].slice(0, 50),
  };
}
