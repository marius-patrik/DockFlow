import { boundsOf } from './core-engine-bounds-of';
import { flattenNodes } from './core-engine-flatten-nodes';
import { num } from './core-engine-num';

/** Uniform-grid spatial index over object bounds. */
export function spatialIndex(doc: unknown, cellSize = 256) {
  const cell = Math.max(16, Math.min(4096, num(cellSize, 256) || 256));
  const cells = new Map<string, string[]>();
  const flat = flattenNodes(doc);
  for (const f of flat) {
    const b = boundsOf(f.node);
    const x0 = Math.floor(b.x / cell);
    const x1 = Math.floor((b.x + b.width) / cell);
    const y0 = Math.floor(b.y / cell);
    const y1 = Math.floor((b.y + b.height) / cell);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4096) continue;
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const key = `${x},${y}`;
        cells.set(key, [...(cells.get(key) ?? []), f.id]);
      }
  }
  return {
    cellSize: cell,
    objects: flat.length,
    cells: cells.size,
    maxCellLoad: [...cells.values()].reduce((m, v) => Math.max(m, v.length), 0),
    index: Object.fromEntries([...cells.entries()].slice(0, 2000)),
  };
}
