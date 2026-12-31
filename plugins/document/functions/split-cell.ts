import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

/** Split a merged cell back into single cells (text stays top-left). */
export function splitCell(grid: TableCellModel[][], row: number, col: number): TableCellModel[][] {
  const next = cloneGrid(grid);
  const cell = next[row]?.[col];
  if (!cell) return next;
  for (let r = row; r < Math.min(next.length, row + cell.rowspan); r += 1) {
    for (let c = col; c < Math.min(next[r]!.length, col + cell.colspan); c += 1) {
      if (r !== row || c !== col) next[r]![c] = emptyCell();
    }
  }
  cell.colspan = 1;
  cell.rowspan = 1;
  return next;
}
