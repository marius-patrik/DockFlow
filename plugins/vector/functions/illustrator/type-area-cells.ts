import type { TypeAreaOptions } from './model';
import type { TypeAreaCell } from './type-system';

export function typeAreaCells(
  frame: { x: number; y: number; width: number; height: number },
  o: TypeAreaOptions,
): TypeAreaCell[] {
  const rows = Math.max(1, o.rows);
  const cols = Math.max(1, o.columns);
  const innerW = frame.width - o.insetSpacing * 2;
  const innerH = frame.height - o.insetSpacing * 2;
  const cellW = (innerW - o.columnGutter * (cols - 1)) / cols;
  const cellH = (innerH - o.rowGutter * (rows - 1)) / rows;
  const cells: TypeAreaCell[] = [];
  const order: [number, number][] = [];
  if (o.flow === 'rows-first')
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) order.push([r, c]);
  else for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) order.push([r, c]);
  order.forEach(([r, c], index) => {
    cells.push({
      x: frame.x + o.insetSpacing + c * (cellW + o.columnGutter),
      y: frame.y + o.insetSpacing + r * (cellH + o.rowGutter),
      width: cellW,
      height: cellH,
      index,
    });
  });
  return cells;
}
