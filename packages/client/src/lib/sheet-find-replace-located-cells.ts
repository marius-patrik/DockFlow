import type { LocatedCell } from '@dockflow/plugin-sheet/functions/sheet-find-replace';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function* locatedCells(
  workbook: SheetWorkbook,
  sheetName?: string | undefined,
): Generator<LocatedCell> {
  for (const sheetId of workbook.sheetOrder) {
    const sheet = workbook.sheets[sheetId];
    if (!sheet || (sheetName && sheet.name !== sheetName)) continue;
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, cell] of Object.entries(cols)) {
        yield { sheet, row: Number(rowKey), column: Number(colKey), cell };
      }
    }
  }
}
