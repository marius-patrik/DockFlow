import { normalizeViewSettings } from '@dockflow/lib/normalize-view-settings';
import { setViewSettings } from '@dockflow/lib/set-view-settings';
import type { SlideDeck } from '@dockflow/lib/slide/slide-model';

export function setOutlineCollapsed(deck: SlideDeck, level: number, collapse: boolean): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  const set = new Set(s.outlineCollapsedLevels);
  if (collapse) set.add(level);
  else set.delete(level);
  return setViewSettings(deck, { outlineCollapsedLevels: [...set].sort((a, b) => a - b) });
}
