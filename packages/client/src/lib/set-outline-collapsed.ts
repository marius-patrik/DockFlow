import { normalizeViewSettings } from './normalize-view-settings';
import { setViewSettings } from './set-view-settings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function setOutlineCollapsed(deck: SlideDeck, level: number, collapse: boolean): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  const set = new Set(s.outlineCollapsedLevels);
  if (collapse) set.add(level);
  else set.delete(level);
  return setViewSettings(deck, { outlineCollapsedLevels: [...set].sort((a, b) => a - b) });
}
