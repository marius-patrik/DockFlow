import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { type OutlineAxis } from '@dockflow/plugin-sheet/functions/sheet-outline';
import { shiftLevels } from './sheet-outline-shift-levels';

export function ungroupRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; axis: OutlineAxis },
) {
  return shiftLevels(workbook, options, -1);
}
