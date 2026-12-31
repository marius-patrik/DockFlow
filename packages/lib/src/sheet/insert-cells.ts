import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { AxisEdit } from '@dockflow/lib/sheet/sheet-reference-rewrite';
import { applyEdit } from '@dockflow/lib/sheet/sheet-structure-apply-edit';
import { requireRange } from '@dockflow/lib/sheet/sheet-structure-require-range';

export function insertCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; shift: 'right' | 'down' },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  const edit: AxisEdit =
    options.shift === 'right'
      ? {
          axis: 'column',
          kind: 'insert',
          at: range.startColumn,
          count: range.endColumn - range.startColumn + 1,
          bandStart: range.startRow,
          bandEnd: range.endRow,
        }
      : {
          axis: 'row',
          kind: 'insert',
          at: range.startRow,
          count: range.endRow - range.startRow + 1,
          bandStart: range.startColumn,
          bandEnd: range.endColumn,
        };
  return applyEdit(workbook, options.sheetName, edit);
}
