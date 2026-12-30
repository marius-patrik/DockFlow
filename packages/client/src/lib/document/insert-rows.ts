import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

export function insertRows(grid: TableCellModel[][], at: number, count = 1): TableCellModel[][] {
  const next = cloneGrid(grid);
  const index = Math.min(next.length, Math.max(0, at));
  const width = next[0]?.length ?? 1;
  for (let i = 0; i < Math.min(100, Math.max(1, count)); i += 1) {
    next.splice(
      index,
      0,
      Array.from({ length: width }, () => emptyCell()),
    );
  }
  return next;
}
