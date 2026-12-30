import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseViewRange } from './parse-view-range';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';

export function freezePanes(
  workbook: SheetWorkbook,
  input: {
    sheetId?: string | undefined;
    kind: 'topRow' | 'firstColumn' | 'custom' | 'none';
    ref?: string | undefined;
  },
) {
  const sheet = sheetOrThrow(workbook, activeSheetId(workbook, input.sheetId) ?? '');
  if (input.kind === 'none') sheet.freeze = undefined;
  else if (input.kind === 'topRow')
    sheet.freeze = { xSplit: 0, ySplit: 1, startRow: 1, startColumn: 0 };
  else if (input.kind === 'firstColumn')
    sheet.freeze = { xSplit: 1, ySplit: 0, startRow: 0, startColumn: 1 };
  else {
    if (!input.ref) throw new Error('Custom freeze needs a cell reference');
    const { startRow, startColumn } = parseViewRange(input.ref);
    if (startRow === 0 && startColumn === 0)
      throw new Error('Freeze panes needs a cell below/right of A1');
    sheet.freeze = { xSplit: startColumn, ySplit: startRow, startRow, startColumn };
  }
  return { workbook, freeze: sheet.freeze ?? null };
}
