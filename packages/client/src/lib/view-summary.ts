import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeViewSettings } from './normalize-view-settings';
import { outlineLines } from './outline-lines';
import { sectionList } from './section-list';
import { zoomLinks } from './zoom-links';

export function viewSummary(deck: SlideDeck) {
  const s = normalizeViewSettings(deck.viewSettings);
  return {
    mode: s.mode,
    slides: deck.slides.length,
    hiddenSlides: deck.slides.filter((sl) => sl.hidden).length,
    sections: sectionList(deck).map((sec) => ({ name: sec.name, count: sec.count })),
    guides: s.guides.length,
    zoomPercent: s.zoomPercent,
    fitToWindow: s.fitToWindow,
    colorMode: s.colorMode,
    outlineLines: outlineLines(deck).length,
    zoomLinks: zoomLinks(deck).length,
    showNotesPane: s.showNotesPane,
    showCommentsPane: s.showCommentsPane,
  };
}
