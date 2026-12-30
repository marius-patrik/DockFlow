import { copyCells } from './copy-cells';
import { pasteCells } from './paste-cells';
import { clone } from './sheet-clipboard-clone';
import { pickSheet } from './sheet-clipboard-pick-sheet';
import { requireRange } from './sheet-clipboard-require-range';
import { setCell } from './sheet-clipboard-set-cell';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function cutCells(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    destinationSheet?: string | undefined;
    destination: string;
  },
): { workbook: SheetWorkbook; moved: number } {
  const { payload } = copyCells(workbook, options);
  const range = requireRange(options.range);
  const cleared = clone(workbook);
  const sourceSheet = pickSheet(cleared, options.sheetName);
  for (let row = range.startRow; row <= range.endRow; row++) {
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      setCell(sourceSheet, row, column, undefined);
    }
  }
  const { workbook: next, pasted } = pasteCells(cleared, {
    payload,
    sheetName: options.destinationSheet ?? options.sheetName,
    destination: options.destination,
    mode: 'all',
  });
  return { workbook: next, moved: pasted };
}
