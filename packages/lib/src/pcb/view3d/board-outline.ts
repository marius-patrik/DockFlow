import type { Board } from '@dockflow/lib/pcb/board';

/** Board outline polygon from Edge.Cuts graphics (bbox fallback). */
export function boardOutline(board: Board): Array<[number, number]> {
  const cuts = board.graphics.filter((g) => g.layer === 'Edge.Cuts');
  const rect = cuts.find((g) => g.kind === 'rect');
  if (rect) {
    const [x1, y1] = rect.start;
    const [x2, y2] = rect.end;
    return [
      [Math.min(x1, x2), Math.min(y1, y2)],
      [Math.max(x1, x2), Math.min(y1, y2)],
      [Math.max(x1, x2), Math.max(y1, y2)],
      [Math.min(x1, x2), Math.max(y1, y2)],
    ];
  }
  const points: Array<[number, number]> = [];
  for (const g of cuts) points.push(g.start, g.end);
  if (points.length === 0) for (const fp of board.footprints) points.push([fp.x, fp.y]);
  if (points.length === 0)
    return [
      [0, 0],
      [100, 0],
      [100, 80],
      [0, 80],
    ];
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const pad = cuts.length ? 0 : 5;
  const minX = Math.min(...xs) - pad;
  const maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad;
  const maxY = Math.max(...ys) + pad;
  return [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
}
