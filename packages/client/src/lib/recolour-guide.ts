import { normalizeViewSettings } from './normalize-view-settings';
import { setViewSettings } from './set-view-settings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function recolourGuide(deck: SlideDeck, guideId: string, color: string): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  return setViewSettings(deck, {
    guides: s.guides.map((g) => (g.id === guideId ? { ...g, color } : g)),
  });
}
