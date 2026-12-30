import {
  columnIndex,
  columnLetters,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import type { ParsedRef } from './sheet-what-if';

/** Parse `Sheet1!B2`, `'My Sheet'!B2` or bare `B2` (first sheet). */
export function parseSheetRef(workbook: SheetWorkbook, input: string): ParsedRef {
  const match = /^(?:'((?:[^']|'')+)'|([A-Za-z0-9_.-]+))?!?\$?([A-Za-z]{1,3})\$?([0-9]+)$/.exec(
    input.trim(),
  );
  if (!match) throw new Error(`Invalid cell reference: ${input}`);
  const sheetName = (match[1]?.replace(/''/g, "'") ?? match[2]) as string | undefined;
  const col = columnIndex(match[3] as string);
  const row = Number(match[4]) - 1;
  if (row < 0 || col < 0 || col > 16383) throw new Error(`Cell out of range: ${input}`);
  const sheetId = sheetName
    ? workbook.sheetOrder.find(
        (id) => workbook.sheets[id]?.name.toLowerCase() === sheetName.toLowerCase(),
      )
    : workbook.sheetOrder[0];
  if (!sheetId || !workbook.sheets[sheetId]) throw new Error(`Unknown sheet: ${sheetName}`);
  return {
    sheetId,
    sheetName: workbook.sheets[sheetId].name,
    row,
    col,
    ref: `${columnLetters(col)}${row + 1}`,
  };
}
