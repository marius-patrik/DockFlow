import { newId, type VectorNode } from './model';

export function translateNode(node: VectorNode, dx: number, dy: number): VectorNode {
  const copy = structuredClone(node) as unknown as Record<string, unknown>;
  const shift = (o: unknown): void => {
    if (!o || typeof o !== 'object') return;
    const r = o as Record<string, unknown>;
    if (typeof r.x === 'number' && typeof r.y === 'number' && !('children' in r)) {
      r.x += dx;
      r.y += dy;
    }
    for (const v of Object.values(r)) {
      if (Array.isArray(v)) v.forEach(shift);
      else if (v && typeof v === 'object') shift(v);
    }
  };
  // Only geometry-bearing fields: anchors/handles/points/centre.
  if (typeof copy.x === 'number') copy.x += dx;
  if (typeof copy.y === 'number') copy.y += dy;
  for (const key of ['subpaths', 'anchors', 'points', 'center', 'start', 'end']) {
    if (key in copy) shift(copy[key]);
  }
  if (copy.kind === 'group' && Array.isArray(copy.children)) {
    copy.children = (copy.children as VectorNode[]).map((c) => translateNode(c, dx, dy));
  }
  copy.id = newId('node');
  return copy as unknown as VectorNode;
}
