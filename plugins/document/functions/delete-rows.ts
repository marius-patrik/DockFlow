import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

export function deleteRows(grid: TableCellModel[][], at: number, count = 1): TableCellModel[][] {
  const next = cloneGrid(grid);
  next.splice(Math.max(0, at), Math.max(1, count));
  return next.length > 0 ? next : [[emptyCell()]];
}
