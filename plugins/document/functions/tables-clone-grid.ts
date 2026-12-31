import type { TableCellModel } from './tables';

export const cloneGrid = (grid: TableCellModel[][]) =>
  grid.map((row) => row.map((cell) => ({ ...cell })));
