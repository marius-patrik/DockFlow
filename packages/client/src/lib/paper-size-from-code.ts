import type { SheetPaperSize } from '@dockflow/plugin-sheet/functions/sheet-model';
import { PAPER_SIZES } from '@dockflow/plugin-sheet/functions/sheet-page-setup';

export function paperSizeFromCode(code: number | undefined): SheetPaperSize {
  return PAPER_SIZES.find((paper) => paper.code === code)?.id ?? 'letter';
}
