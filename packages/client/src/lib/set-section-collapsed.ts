import { normalizeViewSettings } from './normalize-view-settings';
import { setViewSettings } from './set-view-settings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function setSectionCollapsed(deck: SlideDeck, name: string, collapse: boolean): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  const set = new Set(s.collapsedSections);
  if (collapse) set.add(name);
  else set.delete(name);
  return setViewSettings(deck, { collapsedSections: [...set] });
}
