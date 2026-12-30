import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

/** Split into two tables at a row (Word Split Table). */
export function splitTableAtRow(
  grid: TableCellModel[][],
  row: number,
): [TableCellModel[][], TableCellModel[][]] {
  const index = Math.min(grid.length - 1, Math.max(1, row));
  return [cloneGrid(grid.slice(0, index)), cloneGrid(grid.slice(index))];
}
