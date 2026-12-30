import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

/** Insert cells shifting existing cells right or down (Word Insert Cells). */
export function insertCells(
  grid: TableCellModel[][],
  row: number,
  col: number,
  shift: 'right' | 'down',
  count = 1,
): TableCellModel[][] {
  const next = cloneGrid(grid);
  const n = Math.min(63, Math.max(1, count));
  if (shift === 'right') {
    const target = next[Math.min(next.length - 1, Math.max(0, row))]!;
    for (let i = 0; i < n; i += 1) target.splice(Math.max(0, col), 0, emptyCell());
    const width = Math.max(...next.map((entry) => entry.length));
    for (const entry of next) while (entry.length < width) entry.push(emptyCell());
  } else {
    const width = next[0]?.length ?? 1;
    for (let i = 0; i < n; i += 1) {
      const fresh = Array.from({ length: width }, () => emptyCell());
      const source = next[Math.min(next.length - 1, Math.max(0, row))]!;
      for (let c = 0; c < width; c += 1)
        if (c !== col) fresh[c] = { ...(source[c] ?? emptyCell()) };
      next.splice(Math.max(0, row), 0, fresh);
    }
  }
  return next;
}
