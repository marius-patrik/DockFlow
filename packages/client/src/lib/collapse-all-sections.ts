import { sectionList } from './section-list';
import { setViewSettings } from './set-view-settings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function collapseAllSections(deck: SlideDeck, collapse: boolean): SlideDeck {
  return setViewSettings(deck, {
    collapsedSections: collapse ? sectionList(deck).map((s) => s.name) : [],
  });
}
