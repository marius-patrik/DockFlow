import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseSheetRef } from './parse-sheet-ref';
import type { RangeRef } from './sheet-forecast';

export function parseRange(workbook: SheetWorkbook, input: string): RangeRef {
  const [first, second] = input.split(':');
  const start = parseSheetRef(workbook, (first as string).trim());
  const end = second ? parseSheetRef(workbook, `${start.sheetName}!${second.trim()}`) : start;
  const startRow = Math.min(start.row, end.row);
  const endRow = Math.max(start.row, end.row);
  const startCol = Math.min(start.col, end.col);
  const endCol = Math.max(start.col, end.col);
  const sheetPrefix = `'${start.sheetName.replace(/'/g, "''")}'!`;
  return {
    sheetId: start.sheetId,
    sheetName: start.sheetName,
    startRow,
    startCol,
    endRow,
    endCol,
    a1: `${sheetPrefix}$${columnLetters(startCol)}$${startRow + 1}:$${columnLetters(endCol)}$${endRow + 1}`,
  };
}
