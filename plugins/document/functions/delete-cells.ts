import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

/** Delete cells shifting remaining cells left or up (Word Delete Cells). */
export function deleteCells(
  grid: TableCellModel[][],
  row: number,
  col: number,
  shift: 'left' | 'up',
): TableCellModel[][] {
  const next = cloneGrid(grid);
  if (shift === 'left') {
    const target = next[Math.min(next.length - 1, Math.max(0, row))]!;
    target.splice(Math.max(0, col), 1);
    target.push(emptyCell());
  } else {
    for (let r = Math.max(0, row); r < next.length - 1; r += 1) {
      next[r]![col] = { ...(next[r + 1]![col] ?? emptyCell()) };
    }
    next[next.length - 1]![col] = emptyCell();
  }
  return next;
}
