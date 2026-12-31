import { normalizeViewSettings } from '@dockflow/lib/normalize-view-settings';
import type { SlideDeck, SlideViewSettings } from '@dockflow/lib/slide/slide-model';

export function setViewSettings(deck: SlideDeck, patch: Partial<SlideViewSettings>): SlideDeck {
  return {
    ...deck,
    viewSettings: normalizeViewSettings({ ...deck.viewSettings, ...patch }),
  };
}
