import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import type { SlideStatistics } from '@dockflow/plugin-slide/functions/slide-operations';

export function slideStatistics(deck: SlideDeck): SlideStatistics {
  const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
  let shapes = 0,
    wordCount = 0,
    notesWords = 0,
    tables = 0,
    charts = 0,
    images = 0;
  for (const slide of deck.slides) {
    notesWords += words(slide.notes);
    for (const shape of slide.shapes) {
      shapes++;
      wordCount += words(shape.text);
      if (shape.table) {
        tables++;
        wordCount += shape.table.rows.flat().reduce((n, c) => n + words(c), 0);
      }
      if (shape.chart) charts++;
      if (shape.kind === 'image') images++;
    }
  }
  return {
    slides: deck.slides.length,
    hiddenSlides: deck.slides.filter((s) => s.hidden).length,
    shapes,
    words: wordCount,
    notesWords,
    tables,
    charts,
    images,
  };
}
