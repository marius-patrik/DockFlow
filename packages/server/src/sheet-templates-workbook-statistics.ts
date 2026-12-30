import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function workbookStatistics(workbook: SheetWorkbook) {
  let cellsUsed = 0;
  let formulas = 0;
  let numbers = 0;
  let textCells = 0;
  for (const sheet of Object.values(workbook.sheets)) {
    for (const cols of Object.values(sheet.cellData)) {
      for (const cell of Object.values(cols)) {
        cellsUsed++;
        if (cell.f) formulas++;
        if (typeof cell.v === 'number') numbers++;
        if (typeof cell.v === 'string') textCells++;
      }
    }
  }
  return { sheets: workbook.sheetOrder.length, cellsUsed, formulas, numbers, textCells };
}
