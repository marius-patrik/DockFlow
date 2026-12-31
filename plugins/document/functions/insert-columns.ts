import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

export function insertColumns(grid: TableCellModel[][], at: number, count = 1): TableCellModel[][] {
  const next = cloneGrid(grid);
  const width = next[0]?.length ?? 1;
  const index = Math.min(width, Math.max(0, at));
  for (const row of next) {
    for (let i = 0; i < Math.min(63, Math.max(1, count)); i += 1) row.splice(index, 0, emptyCell());
  }
  return next;
}
