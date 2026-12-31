import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function replaceSlideText(deck: SlideDeck, query: string, replacement: string): SlideDeck {
  if (!query) return deck;
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const swap = (text: string) => text.replace(pattern, replacement);
  return {
    ...deck,
    slides: deck.slides.map((slide) => ({
      ...slide,
      notes: swap(slide.notes),
      shapes: slide.shapes.map((shape) => ({
        ...shape,
        text: swap(shape.text),
        table: shape.table
          ? { ...shape.table, rows: shape.table.rows.map((row) => row.map(swap)) }
          : shape.table,
      })),
    })),
  };
}
