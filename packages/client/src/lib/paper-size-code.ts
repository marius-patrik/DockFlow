import type { SheetPaperSize } from '@dockflow/plugin-sheet/functions/sheet-model';
import { PAPER_SIZES } from '@dockflow/plugin-sheet/functions/sheet-page-setup';

export function paperSizeCode(id: SheetPaperSize): number {
  return PAPER_SIZES.find((paper) => paper.id === id)?.code ?? 1;
}
