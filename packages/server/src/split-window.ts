import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseViewRange } from './parse-view-range';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { refOf } from './sheet-view-ref-of';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';

export function splitWindow(
  workbook: SheetWorkbook,
  input: { sheetId?: string | undefined; ref: string },
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  sheetOrThrow(workbook, sheetId);
  const { startRow, startColumn } = parseViewRange(input.ref);
  if (startRow === 0 && startColumn === 0) throw new Error('Split needs a cell below/right of A1');
  const split = {
    xSplit: startColumn,
    ySplit: startRow,
    topLeftRef: refOf(startRow, startColumn),
  };
  workbook.view.splits[sheetId] = split;
  return { workbook, sheetId, split };
}
