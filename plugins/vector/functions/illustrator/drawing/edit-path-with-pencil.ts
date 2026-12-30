import type { Vec, VectorNode } from '../model';
import { asPath } from './as-path';
import { dist } from './dist';
import { lerp } from './lerp';

/**
 * Pencil edit-selected: anchors within range of the stroke move to
 * the nearest stroke point (blended), reshaping the existing path.
 */
export function editPathWithPencil(
  node: VectorNode,
  stroke: Vec[],
  range: number,
): VectorNode | null {
  const path = asPath(node);
  if (!path || stroke.length === 0) return null;
  let touched = false;
  const subpaths = path.subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => {
      let nearest = stroke[0] ?? a.point;
      let d = dist(a.point, nearest);
      for (const p of stroke) {
        const dd = dist(a.point, p);
        if (dd < d) {
          d = dd;
          nearest = p;
        }
      }
      if (d > range) return a;
      touched = true;
      const moved = lerp(a.point, nearest, 0.85);
      const delta = { x: moved.x - a.point.x, y: moved.y - a.point.y };
      const shift = (h?: Vec) => (h ? { x: h.x + delta.x, y: h.y + delta.y } : undefined);
      return { ...a, point: moved, inHandle: shift(a.inHandle), outHandle: shift(a.outHandle) };
    }),
  }));
  return touched ? { ...path, subpaths } : null;
}
