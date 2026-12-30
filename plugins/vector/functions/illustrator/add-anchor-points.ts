import type { Anchor, Subpath } from './model';
import { splitSegment } from './split-segment';

/** Add Anchor Points: subdivide every segment once, preserving curve shape. */
export function addAnchorPoints(subpaths: Subpath[]): Subpath[] {
  return subpaths.map((sp) => {
    const n = sp.anchors.length;
    if (n < 2) return sp;
    const segments = sp.closed ? n : n - 1;
    const anchors: Anchor[] = [];
    for (let i = 0; i < segments; i++) {
      const a = sp.anchors[i];
      const b = sp.anchors[(i + 1) % n];
      if (a === undefined || b === undefined) continue;
      const split = splitSegment(a, b);
      anchors.push(split.a, split.mid);
      if (i === segments - 1 && !sp.closed) anchors.push(split.b);
      else if (i === segments - 1 && sp.closed) {
        const firstAnchor = anchors[0];
        if (firstAnchor) anchors[0] = { ...firstAnchor, inHandle: split.b.inHandle };
      }
    }
    return { closed: sp.closed, anchors };
  });
}
