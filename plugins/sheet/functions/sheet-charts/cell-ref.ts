import { formatA1Range } from '../format-a1-range';

export const cellRef = (row: number, column: number) =>
  formatA1Range({ startRow: row, startColumn: column, endRow: row, endColumn: column });
