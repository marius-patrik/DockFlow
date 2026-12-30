import type { SheetPaperSize } from './sheet-model';
import { PAPER_SIZES } from './sheet-page-setup';

export function paperSizeFromCode(code: number | undefined): SheetPaperSize {
  return PAPER_SIZES.find((paper) => paper.code === code)?.id ?? 'letter';
}
