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

export type PaperSize = 'letter' | 'legal' | 'tabloid' | 'a3' | 'a4' | 'a5';
export type PageOrientation = 'portrait' | 'landscape';

export interface PageMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PrintPageSetup {
  paper: PaperSize;
  orientation: PageOrientation;
  /** Page size in inches after orientation is applied. */
  widthIn: number;
  heightIn: number;
  marginsIn: PageMargins;
  /** Printable area inside the margins, in inches. */
  contentWidthIn: number;
  contentHeightIn: number;
}

/** Portrait paper sizes in inches, as offered by PowerPoint page setup. */
const PAPER_SIZES_IN: Record<PaperSize, { widthIn: number; heightIn: number }> = {
  letter: { widthIn: 8.5, heightIn: 11 },
  legal: { widthIn: 8.5, heightIn: 14 },
  tabloid: { widthIn: 11, heightIn: 17 },
  a3: { widthIn: 11.69, heightIn: 16.54 },
  a4: { widthIn: 8.27, heightIn: 11.69 },
  a5: { widthIn: 5.83, heightIn: 8.27 },
};

export const PAPER_SIZES: PaperSize[] = ['letter', 'legal', 'tabloid', 'a3', 'a4', 'a5'];

/** Resolve paper size, orientation and margins (inches) to a page setup.
 * Margins must leave a positive printable area; bad values are named
 * RangeErrors, never clamped silently. */
export function printPageSetup(
  paper: PaperSize,
  orientation: PageOrientation,
  marginsIn: PageMargins,
): PrintPageSetup {
  const size = PAPER_SIZES_IN[paper];
  const widthIn = orientation === 'landscape' ? size.heightIn : size.widthIn;
  const heightIn = orientation === 'landscape' ? size.widthIn : size.heightIn;
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const margin = marginsIn[side];
    if (!Number.isFinite(margin) || margin < 0) {
      throw new RangeError(`invalid-margin:${side}:${margin}`);
    }
  }
  const contentWidthIn = widthIn - marginsIn.left - marginsIn.right;
  const contentHeightIn = heightIn - marginsIn.top - marginsIn.bottom;
  if (contentWidthIn <= 0 || contentHeightIn <= 0) {
    throw new RangeError(`margins-exceed-page:${paper}:${orientation}`);
  }
  return { paper, orientation, widthIn, heightIn, marginsIn, contentWidthIn, contentHeightIn };
}

/** Place one slide on a print page, centred in the printable area.
 * With `scaleToFit` the slide scales uniformly (up or down) to touch
 * the printable area on its limiting axis, preserving aspect ratio;
 * without it the slide prints at authored size and `overflow` reports
 * honestly when it does not fit. */
export function fitSlideToPage(
  slide: { widthIn: number; heightIn: number },
  page: PrintPageSetup,
  options: { scaleToFit?: boolean; frame?: boolean } = {},
): FittedSlide {
  if (!Number.isFinite(slide.widthIn) || slide.widthIn <= 0) {
    throw new RangeError(`invalid-slide-width:${slide.widthIn}`);
  }
  if (!Number.isFinite(slide.heightIn) || slide.heightIn <= 0) {
    throw new RangeError(`invalid-slide-height:${slide.heightIn}`);
  }
  const scale = options.scaleToFit
    ? Math.min(page.contentWidthIn / slide.widthIn, page.contentHeightIn / slide.heightIn)
    : 1;
  const widthIn = slide.widthIn * scale;
  const heightIn = slide.heightIn * scale;
  const xIn = page.marginsIn.left + (page.contentWidthIn - widthIn) / 2;
  const yIn = page.marginsIn.top + (page.contentHeightIn - heightIn) / 2;
  const overflow = widthIn > page.contentWidthIn || heightIn > page.contentHeightIn;
  return {
    scale,
    xIn,
    yIn,
    widthIn,
    heightIn,
    overflow,
    frame: options.frame ? { xIn, yIn, widthIn, heightIn } : null,
  };
}
