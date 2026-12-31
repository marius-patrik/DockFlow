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

export type HandoutPerPage = 1 | 2 | 3 | 4 | 6 | 9;

export type HandoutOrder = 'horizontal' | 'vertical';

export interface HandoutGrid {
  rows: number;
  cols: number;
  /** The 3-per-page handout carries ruled note lines beside each slide. */
  noteLines: boolean;
}

export const HANDOUT_GRIDS: Record<HandoutPerPage, HandoutGrid> = {
  1: { rows: 1, cols: 1, noteLines: false },
  2: { rows: 2, cols: 1, noteLines: false },
  3: { rows: 3, cols: 1, noteLines: true },
  4: { rows: 2, cols: 2, noteLines: false },
  6: { rows: 3, cols: 2, noteLines: false },
  9: { rows: 3, cols: 3, noteLines: false },
};

export const HANDOUT_PER_PAGE: HandoutPerPage[] = [1, 2, 3, 4, 6, 9];

export interface HandoutCell {
  slide: number;
  /** 0-based cell position on the handout page. */
  row: number;
  col: number;
}

export { type FittedSlide, fitSlideToPage } from './fit-slide-to-page';
export {
  PAPER_SIZES,
  type PageMargins,
  type PageOrientation,
  type PaperSize,
  type PrintPageSetup,
  printPageSetup,
} from './print-page-setup';
