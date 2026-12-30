import { columnIndex } from '@dockflow/plugin-sheet/functions/sheet-model';
import { MAX_SHEET_COLUMN, MAX_SHEET_ROW } from './sheet-view';

/** Parse A1 or A1:B2 into a 0-based range. */
export function parseViewRange(ref: string) {
  const match = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})(?::\$?([A-Za-z]{1,3})\$?(\d{1,7}))?$/.exec(
    ref.trim(),
  );
  if (!match) throw new Error(`Invalid cell reference ${ref}`);
  const startColumn = columnIndex(match[1] ?? '');
  const startRow = Number(match[2]) - 1;
  const endColumn = match[3] ? columnIndex(match[3]) : startColumn;
  const endRow = match[4] ? Number(match[4]) - 1 : startRow;
  if (
    startRow < 0 ||
    endRow < 0 ||
    startRow > MAX_SHEET_ROW ||
    endRow > MAX_SHEET_ROW ||
    startColumn > MAX_SHEET_COLUMN ||
    endColumn > MAX_SHEET_COLUMN
  )
    throw new Error(`Cell reference out of range ${ref}`);
  return {
    startRow: Math.min(startRow, endRow),
    startColumn: Math.min(startColumn, endColumn),
    endRow: Math.max(startRow, endRow),
    endColumn: Math.max(startColumn, endColumn),
  };
}
