import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

/** Merge a rectangle into its top-left cell (text joined, spans set). */
export function mergeCells(
  grid: TableCellModel[][],
  rowFrom: number,
  colFrom: number,
  rowTo: number,
  colTo: number,
): TableCellModel[][] {
  const next = cloneGrid(grid);
  const r0 = Math.max(0, Math.min(rowFrom, rowTo));
  const r1 = Math.min(next.length - 1, Math.max(rowFrom, rowTo));
  const c0 = Math.max(0, Math.min(colFrom, colTo));
  const c1 = Math.min((next[0]?.length ?? 1) - 1, Math.max(colFrom, colTo));
  const texts: string[] = [];
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) if (next[r]![c]!.text) texts.push(next[r]![c]!.text);
  }
  next[r0]![c0] = {
    ...(next[r0]![c0] ?? emptyCell()),
    text: texts.join(' '),
    colspan: c1 - c0 + 1,
    rowspan: r1 - r0 + 1,
  };
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      if (r !== r0 || c !== c0) next[r]![c] = { ...emptyCell(), colspan: 0, rowspan: 0 };
    }
  }
  return next;
}
