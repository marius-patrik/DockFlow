/* Slide printing engine (PLAN 84): print-range parsing, hidden-slide
 * handling, handout page layout and copy/collation order. Pure model —
 * the print backstage and preview surfaces render from this, they do
 * not re-derive it. Slide numbers are 1-based, as in PowerPoint. */

export type PrintRangeKind = 'all' | 'current' | 'selection' | 'custom';

export interface PrintRangeSpec {
  kind: PrintRangeKind;
  /** 1-based current slide, for kind 'current'. */
  current?: number;
  /** 1-based selected slides, for kind 'selection'. */
  selection?: number[];
  /** Custom range text such as "1,3,5-8", for kind 'custom'. */
  custom?: string;
}

export interface ParsedSlideRange {
  slides: number[];
  errors: string[];
}

/** Parse a PowerPoint custom print range: comma/semicolon separated
 * slide numbers and "from-to" spans. Order is preserved, duplicates
 * collapse to their first occurrence, and every bad token is named in
 * `errors` instead of being silently dropped. */
export function parseSlideRange(text: string, slideCount: number): ParsedSlideRange {
  const slides: number[] = [];
  const errors: string[] = [];
  const seen = new Set<number>();
  const push = (slide: number) => {
    if (!seen.has(slide)) {
      seen.add(slide);
      slides.push(slide);
    }
  };
  const tokens = text
    .split(/[,;]/)
    .map((token) => token.trim())
    .filter(Boolean);
  if (tokens.length === 0) errors.push('empty-range');
  for (const token of tokens) {
    const span = token.match(/^(\d+)\s*-\s*(\d+)$/);
    const single = token.match(/^\d+$/);
    if (span) {
      const from = Number(span[1]);
      const to = Number(span[2]);
      if (from > to) {
        errors.push(`reversed-range:${token}`);
      } else if (from < 1 || to > slideCount) {
        errors.push(`out-of-range:${token}`);
      } else {
        for (let slide = from; slide <= to; slide++) push(slide);
      }
    } else if (single) {
      const slide = Number(token);
      if (slide < 1 || slide > slideCount) errors.push(`out-of-range:${token}`);
      else push(slide);
    } else {
      errors.push(`invalid-token:${token}`);
    }
  }
  return { slides, errors };
}

/** Resolve a print-range spec to the concrete 1-based slide list.
 * Hidden slides are excluded unless `includeHidden` is set, matching
 * PowerPoint's "print hidden slides" option. Invalid custom ranges
 * surface their parse errors and print nothing. */
export function resolvePrintSlides(
  spec: PrintRangeSpec,
  deck: { slideCount: number; hidden?: number[]; includeHidden?: boolean },
): ParsedSlideRange {
  const { slideCount } = deck;
  let slides: number[] = [];
  let errors: string[] = [];
  if (spec.kind === 'all') {
    slides = Array.from({ length: slideCount }, (_, index) => index + 1);
  } else if (spec.kind === 'current') {
    if (spec.current === undefined || spec.current < 1 || spec.current > slideCount) {
      errors = [`out-of-range:${spec.current ?? ''}`];
    } else {
      slides = [spec.current];
    }
  } else if (spec.kind === 'selection') {
    const parsed = parseSlideRange((spec.selection ?? []).join(','), slideCount);
    slides = [...parsed.slides].sort((a, b) => a - b);
    errors = parsed.errors;
  } else {
    const parsed = parseSlideRange(spec.custom ?? '', slideCount);
    slides = parsed.slides;
    errors = parsed.errors;
  }
  if (errors.length > 0) return { slides: [], errors };
  if (!deck.includeHidden && deck.hidden && deck.hidden.length > 0) {
    const hidden = new Set(deck.hidden);
    slides = slides.filter((slide) => !hidden.has(slide));
  }
  return { slides, errors };
}

export type HandoutPerPage = 1 | 2 | 3 | 4 | 6 | 9;
export type HandoutOrder = 'horizontal' | 'vertical';

export interface HandoutGrid {
  rows: number;
  cols: number;
  /** The 3-per-page handout carries ruled note lines beside each slide. */
  noteLines: boolean;
}

const HANDOUT_GRIDS: Record<HandoutPerPage, HandoutGrid> = {
  1: { rows: 1, cols: 1, noteLines: false },
  2: { rows: 2, cols: 1, noteLines: false },
  3: { rows: 3, cols: 1, noteLines: true },
  4: { rows: 2, cols: 2, noteLines: false },
  6: { rows: 3, cols: 2, noteLines: false },
  9: { rows: 3, cols: 3, noteLines: false },
};

export const HANDOUT_PER_PAGE: HandoutPerPage[] = [1, 2, 3, 4, 6, 9];

export function handoutGrid(perPage: HandoutPerPage): HandoutGrid {
  return HANDOUT_GRIDS[perPage];
}

export interface HandoutCell {
  slide: number;
  /** 0-based cell position on the handout page. */
  row: number;
  col: number;
}

/** Lay slides out on handout pages. Horizontal order fills across each
 * row first; vertical order fills down each column first, as in
 * PowerPoint's handout order option. The last page may be partial. */
export function handoutPages(
  slides: number[],
  perPage: HandoutPerPage,
  order: HandoutOrder = 'horizontal',
): HandoutCell[][] {
  const { rows, cols } = handoutGrid(perPage);
  const pages: HandoutCell[][] = [];
  for (let start = 0; start < slides.length; start += perPage) {
    const page: HandoutCell[] = [];
    slides.slice(start, start + perPage).forEach((slide, index) => {
      const row = order === 'horizontal' ? Math.floor(index / cols) : index % rows;
      const col = order === 'horizontal' ? index % cols : Math.floor(index / rows);
      page.push({ slide, row, col });
    });
    pages.push(page);
  }
  return pages;
}

/** Page sequence for a print job: collated copies repeat the whole
 * document, uncollated copies repeat each page. Pages are 1-based. */
export function printJobOrder(pageCount: number, copies: number, collate: boolean): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 0) {
    throw new RangeError(`invalid-page-count:${pageCount}`);
  }
  if (!Number.isInteger(copies) || copies < 1) {
    throw new RangeError(`invalid-copies:${copies}`);
  }
  const order: number[] = [];
  if (collate) {
    for (let copy = 0; copy < copies; copy++) {
      for (let page = 1; page <= pageCount; page++) order.push(page);
    }
  } else {
    for (let page = 1; page <= pageCount; page++) {
      for (let copy = 0; copy < copies; copy++) order.push(page);
    }
  }
  return order;
}
