import type { SlideDeck, SlideViewSettings } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeViewSettings } from './normalize-view-settings';

export function setViewSettings(deck: SlideDeck, patch: Partial<SlideViewSettings>): SlideDeck {
  return {
    ...deck,
    viewSettings: normalizeViewSettings({ ...deck.viewSettings, ...patch }),
  };
}
