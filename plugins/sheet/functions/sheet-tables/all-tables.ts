import type { SheetTable, SheetWorkbook, SheetWorksheet } from '../sheet-model';

export function allTables(workbook: SheetWorkbook): { sheet: SheetWorksheet; table: SheetTable }[] {
  const out: { sheet: SheetWorksheet; table: SheetTable }[] = [];
  for (const id of workbook.sheetOrder) {
    const sheet = workbook.sheets[id];
    if (sheet) for (const table of sheet.tables) out.push({ sheet, table });
  }
  return out;
}
