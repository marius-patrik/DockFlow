import { normalizeViewSettings } from './normalize-view-settings';
import { setViewSettings } from './set-view-settings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function moveGuide(deck: SlideDeck, guideId: string, positionIn: number): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  return setViewSettings(deck, {
    guides: s.guides.map((g) => (g.id === guideId ? { ...g, positionIn } : g)),
  });
}
