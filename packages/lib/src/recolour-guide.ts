import { normalizeViewSettings } from '@dockflow/lib/normalize-view-settings';
import { setViewSettings } from '@dockflow/lib/set-view-settings';
import type { SlideDeck } from '@dockflow/lib/slide/slide-model';

export function recolourGuide(deck: SlideDeck, guideId: string, color: string): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  return setViewSettings(deck, {
    guides: s.guides.map((g) => (g.id === guideId ? { ...g, color } : g)),
  });
}
