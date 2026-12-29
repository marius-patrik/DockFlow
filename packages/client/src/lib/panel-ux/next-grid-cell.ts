/**
 * Keyboard navigation for the Database grid (§20 Database): arrows move
 * one cell (clamped, no wrap), Home/End jump to the row ends,
 * Ctrl/Cmd+Home/End to the grid corners, PageUp/PageDown move ten
 * rows, Tab/Shift+Tab walk cells in reading order (wrapping to the
 * next/previous row, stopping at the grid ends so focus can leave).
 * Returns null for keys the grid does not own.
 */
export interface GridCellPosition {
  row: number;
  column: number;
}

export function nextGridCell(
  current: GridCellPosition,
  key: string,
  rowCount: number,
  columnCount: number,
  options: { shift?: boolean; ctrlOrMeta?: boolean } = {},
): GridCellPosition | null {
  if (rowCount <= 0 || columnCount <= 0) return null;
  const row = Math.min(Math.max(current.row, 0), rowCount - 1);
  const column = Math.min(Math.max(current.column, 0), columnCount - 1);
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
      return options.ctrlOrMeta ? { row: 0, column: 0 } : { row, column: 0 };
    case 'End':
      return options.ctrlOrMeta
        ? { row: rowCount - 1, column: columnCount - 1 }
        : { row, column: columnCount - 1 };
    case 'PageDown':
      return { row: Math.min(row + 10, rowCount - 1), column };
    case 'PageUp':
      return { row: Math.max(row - 10, 0), column };
    case 'Tab': {
      const index = row * columnCount + column + (options.shift ? -1 : 1);
      if (index < 0 || index >= rowCount * columnCount) return null;
      return { row: Math.floor(index / columnCount), column: index % columnCount };
    }
    default:
      return null;
  }
}
