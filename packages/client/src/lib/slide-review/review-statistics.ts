import { commentCounts } from '../slide-comments-text';
import type { SlideDeck } from '../slide-model';
import type { ReviewText } from './part-01';
import { reviewTexts } from './review-texts';
import { reviewWords } from './review-words';

export function reviewStatistics(deck: SlideDeck) {
  const texts = reviewTexts(deck);
  const shapeTexts = texts.filter((t) => t.source === 'shape');
  const notesTexts = texts.filter((t) => t.source === 'notes');
  const count = (entries: ReviewText[]) => ({
    words: entries.reduce((n, e) => n + reviewWords(e.text).length, 0),
    characters: entries.reduce((n, e) => n + e.text.replace(/\s/g, '').length, 0),
    charactersWithSpaces: entries.reduce((n, e) => n + e.text.length, 0),
    paragraphs: entries.reduce((n, e) => n + e.text.split(/\n+/).filter((p) => p.trim()).length, 0),
  });
  const all = count(texts);
  return {
    ...all,
    slides: deck.slides.length,
    hiddenSlides: deck.slides.filter((s) => s.hidden).length,
    notesWords: count(notesTexts).words,
    shapeWords: count(shapeTexts).words,
    comments: commentCounts(deck),
    shapes: deck.slides.reduce((n, s) => n + s.shapes.length, 0),
  };
}
