import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { applyEdit } from './sheet-structure-apply-edit';
import { requireRange } from './sheet-structure-require-range';

export function deleteColumns(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  return applyEdit(workbook, options.sheetName, {
    axis: 'column',
    kind: 'delete',
    at: range.startColumn,
    count: range.endColumn - range.startColumn + 1,
  });
}

/* ------------------------------------------------------------------ */
/* Clear, dimensions, hide                                             */
