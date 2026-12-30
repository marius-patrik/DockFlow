import type { Vec, VectorNode } from '../model';
import { splitSegment } from '../split-segment';
import { asPath } from './as-path';
import { clamp } from './clamp';
import { nearestSegment } from './nearest-segment';

/** Add Anchor Point: insert on the nearest segment, curve preserved. */
export function addAnchorAtPoint(node: VectorNode, point: Vec, tolerance = 12): VectorNode | null {
  const path = asPath(node);
  if (!path) return null;
  const hit = nearestSegment(path.subpaths, point, tolerance);
  if (!hit) return null;
  const subpaths = path.subpaths.map((sp, i) => {
    if (i !== hit.subpathIndex) return sp;
    const n = sp.anchors.length;
    const a = sp.anchors[hit.segmentIndex];
    const b = sp.anchors[(hit.segmentIndex + 1) % n];
    if (!a || !b) return sp;
    const split = splitSegment(a, b, clamp(hit.t, 0.02, 0.98));
    const anchors = [...sp.anchors];
    anchors[hit.segmentIndex] = split.a;
    if (hit.segmentIndex + 1 < n) anchors[hit.segmentIndex + 1] = split.b;
    else {
      const firstAnchor = anchors[0];
      if (firstAnchor) anchors[0] = { ...firstAnchor, inHandle: split.b.inHandle };
    }
    anchors.splice(hit.segmentIndex + 1, 0, split.mid);
    return { closed: sp.closed, anchors };
  });
  return { ...path, subpaths };
}
