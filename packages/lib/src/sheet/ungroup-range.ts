import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { OutlineAxis } from '@dockflow/lib/sheet/sheet-outline';
import { shiftLevels } from '@dockflow/lib/sheet/sheet-outline-shift-levels';

export function ungroupRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; axis: OutlineAxis },
) {
  return shiftLevels(workbook, options, -1);
}
