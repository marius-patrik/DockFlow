import type { FindOptions, SlideTextMatch } from '@dockflow/plugin-slide/functions/slide-editing';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { matchOffsets } from './slide-editing-match-offsets';

function replaceInText(
  text: string,
  query: string,
  replacement: string,
  options: FindOptions,
  onlyStart?: number,
): { text: string; count: number } {
  const offsets = matchOffsets(text, query, options).filter(
    (at) => onlyStart === undefined || at === onlyStart,
  );
  if (offsets.length === 0) return { text, count: 0 };
  let next = '';
  let cursor = 0;
  for (const at of offsets) {
    next += text.slice(cursor, at) + replacement;
    cursor = at + query.length;
  }
  return { text: next + text.slice(cursor), count: offsets.length };
}

/** Replace all matches, or the single match identified by `only`. */
export function replaceSlideMatches(
  deck: SlideDeck,
  query: string,
  replacement: string,
  options: FindOptions = {},
  only?: SlideTextMatch,
): { deck: SlideDeck; count: number } {
  if (!query) return { deck, count: 0 };
  let count = 0;
  const swap = (text: string, match: Partial<SlideTextMatch>) => {
    if (
      only &&
      (only.slideIndex !== match.slideIndex ||
        only.shapeId !== match.shapeId ||
        only.field !== match.field ||
        only.row !== match.row ||
        only.col !== match.col)
    ) {
      return text;
    }
    const result = replaceInText(text, query, replacement, options, only?.start);
    count += result.count;
    return result.text;
  };
  const slides = deck.slides.map((slide, slideIndex) => ({
    ...slide,
    notes: swap(slide.notes, { slideIndex, shapeId: '', field: 'notes' }),
    shapes: slide.shapes.map((shape) => ({
      ...shape,
      text: swap(shape.text, { slideIndex, shapeId: shape.id, field: 'text' }),
      table: shape.table
        ? {
            ...shape.table,
            rows: shape.table.rows.map((row, r) =>
              row.map((cell, c) =>
                swap(cell, { slideIndex, shapeId: shape.id, field: 'table', row: r, col: c }),
              ),
            ),
          }
        : shape.table,
    })),
  }));
  return { deck: count > 0 ? { ...deck, slides } : deck, count };
}
