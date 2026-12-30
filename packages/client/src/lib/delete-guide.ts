import { normalizeViewSettings } from './normalize-view-settings';
import { setViewSettings } from './set-view-settings';
import type { SlideDeck } from './slide-model';

export function deleteGuide(deck: SlideDeck, guideId: string): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  return setViewSettings(deck, { guides: s.guides.filter((g) => g.id !== guideId) });
}
