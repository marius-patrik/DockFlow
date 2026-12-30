import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { CellValue } from './sheet-calc';
import type { ParsedRef } from './sheet-what-if';

export function writeCell(
  workbook: SheetWorkbook,
  at: ParsedRef,
  cell: { v?: CellValue; f?: string },
): void {
  const sheet = workbook.sheets[at.sheetId];
  if (!sheet) throw new Error(`Unknown sheet: ${at.sheetName}`);
  sheet.cellData[String(at.row)] ??= {};
  const rowData = sheet.cellData[String(at.row)] as Record<string, { v?: CellValue; f?: string }>;
  const existing = rowData[String(at.col)] ?? {};
  rowData[String(at.col)] = { ...existing, ...cell };
  if (cell.f === undefined && 'v' in cell) {
    delete rowData[String(at.col)]?.f;
  }
}
