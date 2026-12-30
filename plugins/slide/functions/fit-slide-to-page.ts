import type { PrintPageSetup } from './print-page-setup';

export interface FittedSlide {
  /** Uniform scale applied to the slide (1 = authored size). */
  scale: number;
  /** Placed slide rectangle in inches, origin at the page top-left. */
  xIn: number;
  yIn: number;
  widthIn: number;
  heightIn: number;
  /** True when the placed slide spills outside the printable area. */
  overflow: boolean;
  /** Frame rectangle when "frame slides" is on, otherwise null. The
   * frame hugs the placed slide exactly, as PowerPoint draws it. */
  frame: { xIn: number; yIn: number; widthIn: number; heightIn: number } | null;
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
