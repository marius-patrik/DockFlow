import type { SheetPaperSize } from './sheet-model';
import { PAPER_SIZES } from './sheet-page-setup';

export function paperSizeCode(id: SheetPaperSize): number {
  return PAPER_SIZES.find((paper) => paper.id === id)?.code ?? 1;
}
