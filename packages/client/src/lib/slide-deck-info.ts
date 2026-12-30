import type { SlideDeckInfo } from '@dockflow/plugin-slide/functions/slide-file';
import { type SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { slideStatistics } from './slide-statistics';

export function slideDeckInfo(deck: SlideDeck): SlideDeckInfo {
  const stats = slideStatistics(deck);
  return {
    title: deck.title,
    slideCount: stats.slides,
    hiddenSlides: stats.hiddenSlides,
    shapeCount: stats.shapes,
    wordCount: stats.words,
    notesSlides: deck.slides.filter((sl) => sl.notes.trim()).length,
    tables: stats.tables,
    charts: stats.charts,
    images: stats.images,
    sizeBytes: new TextEncoder().encode(JSON.stringify(deck)).length,
    final: deck.final,
    pinned: deck.pinned,
    properties: deck.properties,
  };
}
