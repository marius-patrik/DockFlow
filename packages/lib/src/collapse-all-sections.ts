import { sectionList } from '@dockflow/lib/section-list';
import { setViewSettings } from '@dockflow/lib/set-view-settings';
import type { SlideDeck } from '@dockflow/lib/slide/slide-model';

export function collapseAllSections(deck: SlideDeck, collapse: boolean): SlideDeck {
  return setViewSettings(deck, {
    collapsedSections: collapse ? sectionList(deck).map((s) => s.name) : [],
  });
}
