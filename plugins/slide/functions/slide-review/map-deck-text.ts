import type { SlideDeck } from '../slide-model';

export function mapDeckText(deck: SlideDeck, fn: (text: string) => string): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => ({
      ...slide,
      notes: fn(slide.notes),
      shapes: slide.shapes.map((shape) => ({
        ...shape,
        text: fn(shape.text),
        table: shape.table
          ? { ...shape.table, rows: shape.table.rows.map((row) => row.map(fn)) }
          : shape.table,
      })),
    })),
  };
}
