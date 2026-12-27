import {
  makeSlideShape,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideShape,
} from './slide-model';

/** Pure deck operations shared by the Slide panel and smoke tests. */

export function duplicateSlide(slide: Slide): Slide {
  return {
    ...slide,
    id: newSlideId(),
    shapes: slide.shapes.map((s) => ({ ...s, id: newSlideId() })),
  };
}

export function duplicateShape(shape: SlideShape): SlideShape {
  return { ...shape, id: newSlideId(), x: shape.x + 0.3, y: shape.y + 0.3, role: 'none' };
}

export type ArrangeMode = 'front' | 'forward' | 'backward' | 'back';

export function arrangeShape(shapes: SlideShape[], id: string, mode: ArrangeMode): SlideShape[] {
  const index = shapes.findIndex((s) => s.id === id);
  if (index < 0) return shapes;
  const next = [...shapes];
  const [shape] = next.splice(index, 1);
  const target =
    mode === 'front'
      ? next.length
      : mode === 'back'
        ? 0
        : mode === 'forward'
          ? Math.min(next.length, index + 1)
          : Math.max(0, index - 1);
  next.splice(target, 0, shape);
  return next;
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** Align one shape against the slide (PowerPoint Align relative to slide). */
export function alignShapeToSlide(
  shape: SlideShape,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
  mode: AlignMode,
): SlideShape {
  switch (mode) {
    case 'left':
      return { ...shape, x: 0 };
    case 'center':
      return { ...shape, x: (deck.widthIn - shape.w) / 2 };
    case 'right':
      return { ...shape, x: deck.widthIn - shape.w };
    case 'top':
      return { ...shape, y: 0 };
    case 'middle':
      return { ...shape, y: (deck.heightIn - shape.h) / 2 };
    case 'bottom':
      return { ...shape, y: deck.heightIn - shape.h };
  }
}

export function countSlideTextMatches(deck: SlideDeck, query: string): number {
  if (!query) return 0;
  const needle = query.toLowerCase();
  let count = 0;
  for (const slide of deck.slides) {
    for (const shape of slide.shapes) {
      const haystacks = [shape.text, ...(shape.table?.rows.flat() ?? [])];
      for (const text of haystacks) {
        count += text.toLowerCase().split(needle).length - 1;
      }
    }
    count += slide.notes.toLowerCase().split(needle).length - 1;
  }
  return count;
}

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

export function makeTableShape(rows = 3, cols = 3): SlideShape {
  return makeSlideShape({
    kind: 'table',
    name: 'Table',
    x: 1.7,
    y: 2,
    w: 10,
    h: 0.6 + rows * 0.55,
    table: {
      headerRow: true,
      bandedRows: true,
      rows: Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (r === 0 ? `Header ${c + 1}` : '')),
      ),
    },
  });
}

export function makeChartShape(): SlideShape {
  return makeSlideShape({
    kind: 'chart',
    name: 'Chart',
    x: 2.2,
    y: 1.8,
    w: 8.9,
    h: 4.8,
    chart: {
      chartType: 'bar',
      categories: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [{ name: 'Series 1', values: [4, 7, 5, 9], color: '#2563eb' }],
    },
  });
}

/** Visible slide indexes for a show: hidden slides are skipped. */
export function visibleSlideIndexes(deck: SlideDeck): number[] {
  const visible = deck.slides.flatMap((s, i) => (s.hidden ? [] : [i]));
  return visible.length > 0 ? visible : deck.slides.map((_, i) => i);
}
