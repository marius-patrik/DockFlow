import { flattenSubpath, nodeBounds, nodeSubpaths, type VectorNode } from '../model';

export function nodeArea(node: VectorNode): number {
  let area = 0;
  for (const sp of nodeSubpaths(node)) {
    if (!sp.closed) continue;
    const pts = flattenSubpath(sp, 12);
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (a === undefined || b === undefined) continue;
      sum += a.x * b.y - b.x * a.y;
    }
    area += Math.abs(sum / 2);
  }
  if (area === 0) {
    const b = nodeBounds(node);
    area = Math.max(1, b.width * b.height);
  }
  return area;
}
