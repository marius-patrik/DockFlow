import type { Vec, VectorNode } from '../model';
import { asPath } from './as-path';
import { convertAnchor } from './convert-anchor';
import { nearestAnchor } from './nearest-anchor';

/** Anchor Point tool: click converts corner↔smooth; drag sets a handle. */
export function convertAnchorAtPoint(
  node: VectorNode,
  point: Vec,
  dragTo?: Vec,
  tolerance = 12,
): VectorNode | null {
  const path = asPath(node);
  if (!path) return null;
  const hit = nearestAnchor(path.subpaths, point, tolerance);
  if (!hit) return null;
  const subpaths = path.subpaths.map((sp, i) => {
    if (i !== hit.subpathIndex) return sp;
    const n = sp.anchors.length;
    const prev = sp.anchors[(hit.anchorIndex - 1 + n) % n];
    const next = sp.anchors[(hit.anchorIndex + 1) % n];
    return {
      closed: sp.closed,
      anchors: sp.anchors.map((a, j) =>
        j === hit.anchorIndex
          ? convertAnchor(
              a,
              {
                prev: sp.closed || hit.anchorIndex > 0 ? prev?.point : undefined,
                next: sp.closed || hit.anchorIndex < n - 1 ? next?.point : undefined,
              },
              dragTo,
            )
          : a,
      ),
    };
  });
  return { ...path, subpaths };
}
