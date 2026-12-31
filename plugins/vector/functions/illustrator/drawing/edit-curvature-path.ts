import type { VectorNode } from '../model';
import { asPath } from './as-path';
import { curvatureSubpath } from './curvature-subpath';
import type { CurvatureEdit } from './drawing-types';
import { nearestSegment } from './nearest-segment';

/** Curvature tool editing an existing path: drag/add/remove/corner. */
export function editCurvaturePath(
  node: VectorNode,
  subpathIndex: number,
  edit: CurvatureEdit,
): VectorNode | null {
  const path = asPath(node);
  if (!path || !path.subpaths[subpathIndex]) return null;
  const sp = path.subpaths[subpathIndex];
  const corners = sp.anchors.flatMap((a, i) => (a.smooth ? [] : [i]));
  let points = sp.anchors.map((a) => a.point);
  let nextCorners = corners;
  if (edit.action === 'move') {
    if (!points[edit.anchorIndex]) return null;
    points = points.map((p, i) => (i === edit.anchorIndex ? edit.to : p));
  } else if (edit.action === 'remove') {
    if (points.length <= 2) return null;
    points = points.filter((_, i) => i !== edit.anchorIndex);
    nextCorners = corners
      .filter((i) => i !== edit.anchorIndex)
      .map((i) => (i > edit.anchorIndex ? i - 1 : i));
  } else if (edit.action === 'corner') {
    nextCorners = corners.includes(edit.anchorIndex)
      ? corners.filter((i) => i !== edit.anchorIndex)
      : [...corners, edit.anchorIndex];
  } else {
    const hit = nearestSegment([sp], edit.point);
    const at = hit ? hit.segmentIndex + 1 : points.length;
    points = [...points.slice(0, at), edit.point, ...points.slice(at)];
    nextCorners = corners.map((i) => (i >= at ? i + 1 : i));
  }
  const subpaths = path.subpaths.map((s, i) =>
    i === subpathIndex ? curvatureSubpath(points, nextCorners, sp.closed) : s,
  );
  return { ...path, subpaths };
}
