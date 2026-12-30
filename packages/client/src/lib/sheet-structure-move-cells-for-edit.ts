import { adjustSpan } from './adjust-span';
import type { SheetCell, SheetWorksheet } from '@dockflow/plugin-sheet/functions/sheet-model';
import { type AxisEdit } from '@dockflow/plugin-sheet/functions/sheet-reference-rewrite';
import { MAX_COLUMNS, MAX_ROWS } from '@dockflow/plugin-sheet/functions/sheet-structure';

/* ------------------------------------------------------------------ */

export function moveCellsForEdit(sheet: SheetWorksheet, edit: AxisEdit): number {
  let moved = 0;
  const next: SheetWorksheet['cellData'] = {};
  for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
    const row = Number(rowKey);
    for (const [colKey, cell] of Object.entries(cols)) {
      const column = Number(colKey);
      let newRow = row;
      let newColumn = column;
      if (edit.axis === 'row') {
        const span = adjustSpan(row, row, column, column, edit);
        if (!span) continue;
        newRow = span[0];
      } else {
        const span = adjustSpan(column, column, row, row, edit);
        if (!span) continue;
        newColumn = span[0];
      }
      if (newRow >= MAX_ROWS || newColumn >= MAX_COLUMNS) {
        throw new Error('Insert would push cells past the sheet limit');
      }
      if (newRow !== row || newColumn !== column) moved += 1;
      next[String(newRow)] ??= {};
      (next[String(newRow)] as Record<string, SheetCell>)[String(newColumn)] = cell;
    }
  }
  sheet.cellData = next;
  return moved;
}
