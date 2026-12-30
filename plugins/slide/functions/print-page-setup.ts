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
