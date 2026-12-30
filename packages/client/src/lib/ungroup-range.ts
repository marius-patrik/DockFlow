import type { SheetWorkbook } from './sheet-model';
import type { OutlineAxis } from './sheet-outline';
import { shiftLevels } from './sheet-outline-shift-levels';

export function ungroupRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; axis: OutlineAxis },
) {
  return shiftLevels(workbook, options, -1);
}
