import type { SlideDeck } from '../slide-model';
import type { ReviewText } from './part-01';

export function reviewTexts(deck: SlideDeck): ReviewText[] {
  const out: ReviewText[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const shape of slide.shapes) {
      if (shape.text.trim())
        out.push({
          slideIndex,
          slideId: slide.id,
          shapeId: shape.id,
          source: 'shape',
          text: shape.text,
        });
      if (shape.table)
        for (const row of shape.table.rows)
          for (const cell of row)
            if (cell.trim())
              out.push({
                slideIndex,
                slideId: slide.id,
                shapeId: shape.id,
                source: 'shape',
                text: cell,
              });
    }
    if (slide.notes.trim())
      out.push({ slideIndex, slideId: slide.id, shapeId: '', source: 'notes', text: slide.notes });
  });
  return out;
}
