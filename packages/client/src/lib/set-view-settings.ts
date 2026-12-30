import { normalizeViewSettings } from './normalize-view-settings';
import type { SlideDeck, SlideViewSettings } from './slide-model';

export function setViewSettings(deck: SlideDeck, patch: Partial<SlideViewSettings>): SlideDeck {
  return {
    ...deck,
    viewSettings: normalizeViewSettings({ ...deck.viewSettings, ...patch }),
  };
}
