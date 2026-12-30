import type { SlideDeck } from '../slide-model';

/** Inspector clean: remove comments, notes, hidden slides, properties. */
export function cleanDocument(deck: SlideDeck): SlideDeck {
  const visible = deck.slides.filter((s) => !s.hidden);
  return {
    ...deck,
    properties: {
      author: '',
      subject: '',
      keywords: '',
      comments: '',
      category: '',
      status: '',
      company: '',
    },
    reviewRevisions: [],
    slides: (visible.length ? visible : deck.slides).map((slide) => ({
      ...slide,
      hidden: false,
      notes: '',
      comments: [],
    })),
  };
}
