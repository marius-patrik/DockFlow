import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { applyEdit } from '@dockflow/lib/sheet/sheet-structure-apply-edit';
import { requireRange } from '@dockflow/lib/sheet/sheet-structure-require-range';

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
