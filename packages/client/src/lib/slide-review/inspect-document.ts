import { commentCounts } from '../slide-comments-text';
import type { SlideDeck } from '../slide-model';

export function inspectDocument(deck: SlideDeck) {
  return {
    comments: commentCounts(deck).total,
    notesSlides: deck.slides.filter((s) => s.notes.trim()).length,
    hiddenSlides: deck.slides.filter((s) => s.hidden).length,
    personalProperties: [
      deck.properties.author,
      deck.properties.company,
      deck.properties.keywords,
    ].filter(Boolean).length,
    pendingRevisions: deck.reviewRevisions.filter((r) => r.status === 'pending').length,
  };
}
