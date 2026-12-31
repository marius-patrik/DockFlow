import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { isDataTableFormula } from './is-data-table-formula';
import { isVolatileFormula } from './is-volatile-formula';
import type { FormulaCellRef } from './sheet-calculation';

export function formulaCells(wb: SheetWorkbook, sheetId?: string): FormulaCellRef[] {
  const out: FormulaCellRef[] = [];
  for (const id of wb.sheetOrder) {
    if (sheetId && id !== sheetId) continue;
    const sheet = wb.sheets[id];
    if (!sheet) continue;
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, cell] of Object.entries(cols)) {
        if (!cell.f) continue;
        const row = Number(rowKey);
        const col = Number(colKey);
        out.push({
          sheetId: id,
          sheet: sheet.name,
          row,
          col,
          ref: `${columnLetters(col)}${row + 1}`,
          formula: cell.f,
          stored: cell.v ?? null,
          volatile: isVolatileFormula(cell.f),
          dataTable: isDataTableFormula(cell.f),
        });
      }
    }
  }
  return out;
}
