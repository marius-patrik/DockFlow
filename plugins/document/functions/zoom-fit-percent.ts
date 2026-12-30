import type { ZoomFitMode } from './view';

/** Zoom percent for a fit mode given viewport + page geometry (px). */
export function zoomFitPercent(input: {
  mode: ZoomFitMode;
  viewportWidth: number;
  viewportHeight: number;
  pageWidth: number;
  pageHeight: number;
  textWidth?: number;
  manyPages?: number;
  percent?: number;
}): number {
  const vw = Math.max(1, input.viewportWidth || 1);
  const vh = Math.max(1, input.viewportHeight || 1);
  const pw = Math.max(1, input.pageWidth || 1);
  const ph = Math.max(1, input.pageHeight || 1);
  const tw = Math.max(1, input.textWidth || pw);
  let ratio: number;
  switch (input.mode) {
    case 'page-width':
      ratio = vw / pw;
      break;
    case 'text-width':
      ratio = vw / tw;
      break;
    case 'fit-page':
    case 'whole-page':
    case 'one-page':
      ratio = Math.min(vw / pw, vh / ph);
      break;
    case 'many-pages':
    case 'multiple-pages': {
      const count = Math.min(16, Math.max(2, Math.round(input.manyPages || 4)));
      const cols = Math.ceil(Math.sqrt(count));
      const rows = Math.ceil(count / cols);
      ratio = Math.min(vw / (pw * cols), vh / (ph * rows));
      break;
    }
    default:
      return Math.min(500, Math.max(10, Math.round(input.percent || 100)));
  }
  return Math.min(500, Math.max(10, Math.floor(ratio * 100)));
}
