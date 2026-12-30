import type { SheetClipboardPayload } from '@dockflow/plugin-sheet/functions/sheet-clipboard';
import { cellAt } from './sheet-clipboard-cell-at';
import { isBlank } from './sheet-clipboard-is-blank';
import { pickSheet } from './sheet-clipboard-pick-sheet';
import { requireRange } from './sheet-clipboard-require-range';
import { type SheetCell, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function copyCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string },
): { payload: SheetClipboardPayload } {
  const sheet = pickSheet(workbook, options.sheetName);
  const range = requireRange(options.range);
  const cells: SheetClipboardPayload['cells'] = [];
  for (let row = range.startRow; row <= range.endRow; row++) {
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      const cell = cellAt(sheet, row, column);
      if (!isBlank(cell)) {
        cells.push({
          row: row - range.startRow,
          column: column - range.startColumn,
          cell: structuredClone(cell as SheetCell),
        });
      }
    }
  }
  return {
    payload: {
      sourceSheet: sheet.name,
      sourceRange: options.range,
      rows: range.endRow - range.startRow + 1,
      columns: range.endColumn - range.startColumn + 1,
      cells,
    },
  };
}
