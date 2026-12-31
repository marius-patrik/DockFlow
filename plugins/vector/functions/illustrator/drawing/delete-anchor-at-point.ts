import type { Vec, VectorNode } from '../model';
import { asPath } from './as-path';
import { nearestAnchor } from './nearest-anchor';

/** Delete Anchor Point: remove the nearest anchor, curve reshapes. */
export function deleteAnchorAtPoint(
  node: VectorNode,
  point: Vec,
  tolerance = 12,
): VectorNode | null {
  const path = asPath(node);
  if (!path) return null;
  const hit = nearestAnchor(path.subpaths, point, tolerance);
  if (!hit) return null;
  const subpaths = path.subpaths
    .map((sp, i) =>
      i === hit.subpathIndex
        ? { closed: sp.closed, anchors: sp.anchors.filter((_, j) => j !== hit.anchorIndex) }
        : sp,
    )
    .filter((sp) => sp.anchors.length >= 2);
  if (subpaths.length === 0) return null;
  return { ...path, subpaths };
}
