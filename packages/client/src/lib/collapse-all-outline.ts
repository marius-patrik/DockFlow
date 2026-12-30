import { setViewSettings } from './set-view-settings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function collapseAllOutline(deck: SlideDeck, collapse: boolean): SlideDeck {
  return setViewSettings(deck, { outlineCollapsedLevels: collapse ? [0] : [] });
}
