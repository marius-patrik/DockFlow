import type { PathIntersection, Segment } from './drawing-finish';
import { dist } from './drawing-finish-dist';
import { flattenSubpath, nodeSubpaths, type Vec, type VectorDocument } from './model';
import { segmentIntersection } from './segment-intersection';

function documentSegments(doc: VectorDocument): Segment[] {
  const segments: Segment[] = [];
  let chain = 0;
  for (const node of doc.nodes) {
    if (!node.visible) continue;
    for (const sp of nodeSubpaths(node)) {
      const pts = flattenSubpath(sp, 16);
      const count = sp.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < count; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (a === undefined || b === undefined) continue;
        if (dist(a, b) > 1e-9)
          segments.push({ a, b, nodeName: node.name, chain, index: i, chainLength: count });
      }
      chain++;
    }
  }
  return segments;
}

/**
 * Every crossing between artwork paths (flattened Béziers), optionally
 * only those near a point. Adjacent segments of one chain never count
 * (they meet at their shared vertex by construction); a crossing at a
 * shared endpoint of two chains does count.
 */
export function pathIntersections(
  doc: VectorDocument,
  near?: Vec,
  tolerance = Number.POSITIVE_INFINITY,
): PathIntersection[] {
  const segments = documentSegments(doc);
  const out: PathIntersection[] = [];
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const s = segments[i];
      const t = segments[j];
      if (s === undefined || t === undefined) continue;
      // Same-chain segments meeting at a vertex are not a crossing.
      if (
        s.chain === t.chain &&
        (dist(s.a, t.a) < 1e-9 ||
          dist(s.a, t.b) < 1e-9 ||
          dist(s.b, t.a) < 1e-9 ||
          dist(s.b, t.b) < 1e-9)
      )
        continue;
      // Cheap reject before the exact test.
      if (
        Math.max(s.a.x, s.b.x) < Math.min(t.a.x, t.b.x) ||
        Math.max(t.a.x, t.b.x) < Math.min(s.a.x, s.b.x) ||
        Math.max(s.a.y, s.b.y) < Math.min(t.a.y, t.b.y) ||
        Math.max(t.a.y, t.b.y) < Math.min(s.a.y, s.b.y)
      )
        continue;
      const hit = segmentIntersection(s.a, s.b, t.a, t.b);
      if (!hit) continue;
      if (near && dist(hit, near) > tolerance) continue;
      if (out.some((o) => dist(o.point, hit) < 0.5)) continue;
      out.push({ point: hit, label: `${s.nodeName} × ${t.nodeName} intersection` });
      if (out.length >= 200) return out;
    }
  }
  return out;
}
