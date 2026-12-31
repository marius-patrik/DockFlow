import { normalizeViewSettings } from '@dockflow/lib/normalize-view-settings';
import { setViewSettings } from '@dockflow/lib/set-view-settings';
import type { SlideDeck } from '@dockflow/lib/slide/slide-model';

export function setSectionCollapsed(deck: SlideDeck, name: string, collapse: boolean): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  const set = new Set(s.collapsedSections);
  if (collapse) set.add(name);
  else set.delete(name);
  return setViewSettings(deck, { collapsedSections: [...set] });
}
