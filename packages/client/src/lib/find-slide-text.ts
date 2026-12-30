import type { FindOptions, SlideTextMatch } from '@dockflow/plugin-slide/functions/slide-editing';
import { matchOffsets } from './slide-editing-match-offsets';
import { type SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

function snippetAround(text: string, start: number, end: number): string {
  const from = Math.max(0, start - 24);
  const to = Math.min(text.length, end + 24);
  return `${from > 0 ? '…' : ''}${text.slice(from, to).replace(/\n/g, ' ')}${to < text.length ? '…' : ''}`;
}

/** Every occurrence of query in shape text, table cells and notes. */
export function findSlideText(
  deck: SlideDeck,
  query: string,
  options: FindOptions = {},
): SlideTextMatch[] {
  const matches: SlideTextMatch[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const shape of slide.shapes) {
      for (const start of matchOffsets(shape.text, query, options)) {
        matches.push({
          slideIndex,
          slideId: slide.id,
          shapeId: shape.id,
          field: 'text',
          start,
          end: start + query.length,
          snippet: snippetAround(shape.text, start, start + query.length),
        });
      }
      shape.table?.rows.forEach((row, r) => {
        row.forEach((cell, c) => {
          for (const start of matchOffsets(cell, query, options)) {
            matches.push({
              slideIndex,
              slideId: slide.id,
              shapeId: shape.id,
              field: 'table',
              row: r,
              col: c,
              start,
              end: start + query.length,
              snippet: snippetAround(cell, start, start + query.length),
            });
          }
        });
      });
    }
    for (const start of matchOffsets(slide.notes, query, options)) {
      matches.push({
        slideIndex,
        slideId: slide.id,
        shapeId: '',
        field: 'notes',
        start,
        end: start + query.length,
        snippet: snippetAround(slide.notes, start, start + query.length),
      });
    }
  });
  return matches;
}
