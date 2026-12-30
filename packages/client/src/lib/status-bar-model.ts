import { normalizeViewSettings } from './normalize-view-settings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/* ---------------- Status bar / summary (§11.3) ---------------- */

export function statusBarModel(deck: SlideDeck, slideIndex: number) {
  const s = normalizeViewSettings(deck.viewSettings);
  return {
    slide: Math.min(Math.max(0, slideIndex), deck.slides.length - 1) + 1,
    total: deck.slides.length,
    language: deck.reviewSettings.proofingLanguage,
    spellcheck: deck.reviewSettings.checkSpelling,
    comments: deck.slides.reduce((n, sl) => n + sl.comments.length, 0),
    showNotes: s.statusBarNotes && s.showNotesPane,
    showComments: s.statusBarComments && s.showCommentsPane,
    view: s.mode,
    zoomPercent: s.zoomPercent,
    fitToWindow: s.fitToWindow,
  };
}
