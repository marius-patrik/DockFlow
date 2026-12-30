import { setViewSettings } from './set-view-settings';
import type { SlideDeck } from './slide-model';

export function collapseAllOutline(deck: SlideDeck, collapse: boolean): SlideDeck {
  return setViewSettings(deck, { outlineCollapsedLevels: collapse ? [0] : [] });
}
