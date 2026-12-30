import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { setViewSettings } from './set-view-settings';

export function collapseAllOutline(deck: SlideDeck, collapse: boolean): SlideDeck {
  return setViewSettings(deck, { outlineCollapsedLevels: collapse ? [0] : [] });
}
