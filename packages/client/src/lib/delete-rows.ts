import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { applyEdit } from './sheet-structure-apply-edit';
import { requireRange } from './sheet-structure-require-range';

export function deleteRows(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  return applyEdit(workbook, options.sheetName, {
    axis: 'row',
    kind: 'delete',
    at: range.startRow,
    count: range.endRow - range.startRow + 1,
  });
}
