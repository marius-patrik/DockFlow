import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

export function deleteColumns(grid: TableCellModel[][], at: number, count = 1): TableCellModel[][] {
  const next = cloneGrid(grid);
  for (const row of next) {
    row.splice(Math.max(0, at), Math.max(1, count));
    if (row.length === 0) row.push(emptyCell());
  }
  return next;
}
