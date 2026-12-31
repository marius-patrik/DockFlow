import { rewriteWorkbookReferences } from '@dockflow/lib/sheet/rewrite-workbook-references';
import type { SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import type { AxisEdit } from '@dockflow/lib/sheet/sheet-reference-rewrite';
import { MAX_COLUMNS, MAX_ROWS } from '@dockflow/lib/sheet/sheet-structure';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { moveCellsForEdit } from '@dockflow/lib/sheet/sheet-structure-move-cells-for-edit';
import { pickSheet } from '@dockflow/lib/sheet/sheet-structure-pick-sheet';
import { shiftDimensionData } from '@dockflow/lib/sheet/sheet-structure-shift-dimension-data';

export function applyEdit(
  workbook: SheetWorkbook,
  sheetName: string | undefined,
  edit: AxisEdit,
): { workbook: SheetWorkbook; moved: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, sheetName);
  const moved = moveCellsForEdit(sheet, edit);
  if (edit.bandStart === undefined) {
    if (edit.axis === 'row') {
      sheet.rowData = shiftDimensionData(sheet.rowData, edit);
      sheet.rowCount = Math.min(
        MAX_ROWS,
        Math.max(1, sheet.rowCount + (edit.kind === 'insert' ? edit.count : -edit.count)),
      );
    } else {
      sheet.columnData = shiftDimensionData(sheet.columnData, edit) as SheetWorksheet['columnData'];
      sheet.columnCount = Math.min(
        MAX_COLUMNS,
        Math.max(1, sheet.columnCount + (edit.kind === 'insert' ? edit.count : -edit.count)),
      );
    }
  }
  rewriteWorkbookReferences(next, sheet, edit);
  return { workbook: next, moved };
}
