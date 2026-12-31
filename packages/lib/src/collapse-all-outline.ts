import { setViewSettings } from '@dockflow/lib/set-view-settings';
import type { SlideDeck } from '@dockflow/lib/slide/slide-model';

export function collapseAllOutline(deck: SlideDeck, collapse: boolean): SlideDeck {
  return setViewSettings(deck, { outlineCollapsedLevels: collapse ? [0] : [] });
}
