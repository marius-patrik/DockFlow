/** A cell position in the database grid (0-based row and column). */
export interface GridCellPosition {
  row: number;
  column: number;
}

/**
 * Next cell for grid keyboard navigation (UX checklist §20 Database):
 * arrows move one cell (clamped at edges, no wrap), Home/End jump to
 * the row's first/last column, Ctrl+Home/Ctrl+End to the grid's
 * first/last cell, PageUp/PageDown move one page of rows. Returns
 * null for keys the grid does not own.
 */
export function gridCellTarget(
  current: GridCellPosition,
  rowCount: number,
  columnCount: number,
  key: string,
  modifiers: { ctrlKey?: boolean; metaKey?: boolean } = {},
  pageRows = 10,
): GridCellPosition | null {
  if (rowCount <= 0 || columnCount <= 0) return null;
  const row = Math.min(Math.max(current.row, 0), rowCount - 1);
  const column = Math.min(Math.max(current.column, 0), columnCount - 1);
  const jump = Boolean(modifiers.ctrlKey || modifiers.metaKey);
  switch (key) {
    case 'ArrowDown':
      return { row: Math.min(row + 1, rowCount - 1), column };
    case 'ArrowUp':
      return { row: Math.max(row - 1, 0), column };
    case 'ArrowRight':
      return { row, column: Math.min(column + 1, columnCount - 1) };
    case 'ArrowLeft':
      return { row, column: Math.max(column - 1, 0) };
    case 'Home':
      return jump ? { row: 0, column: 0 } : { row, column: 0 };
    case 'End':
      return jump
        ? { row: rowCount - 1, column: columnCount - 1 }
        : { row, column: columnCount - 1 };
    case 'PageDown':
      return { row: Math.min(row + pageRows, rowCount - 1), column };
    case 'PageUp':
      return { row: Math.max(row - pageRows, 0), column };
    default:
      return null;
  }
}
