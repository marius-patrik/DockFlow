import { flattenSubpath, nodeBounds, nodeSubpaths, type Vec, type VectorDocument } from './model';
import { flattenNodes } from './selection-flatten-nodes';
import type { SnapResult } from './selection-transform';
import { segmentDistance } from './selection-transform-segment-distance';

/** Smart-guide snapping: anchor, centre, intersection, tangent, path. */
export function smartSnap(
  doc: VectorDocument,
  point: Vec,
  tolerance: number,
  excludeIds: string[] = [],
): SnapResult | null {
  const excluded = new Set(excludeIds);
  const candidates: (SnapResult & { distance: number })[] = [];
  const segments: { a: Vec; b: Vec; nodeId: string }[] = [];
  for (const { node, selectable } of flattenNodes(doc)) {
    if (!selectable || excluded.has(node.id)) continue;
    const b = nodeBounds(node);
    const centre = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    candidates.push({
      point: centre,
      kind: 'centre',
      nodeId: node.id,
      distance: Math.hypot(point.x - centre.x, point.y - centre.y),
    });
    for (const sp of nodeSubpaths(node)) {
      for (const anchor of sp.anchors) {
        candidates.push({
          point: anchor.point,
          kind: 'anchor',
          nodeId: node.id,
          distance: Math.hypot(point.x - anchor.point.x, point.y - anchor.point.y),
        });
      }
      const ring = flattenSubpath(sp, 12);
      for (let s = 0; s + 1 < ring.length && segments.length < 4000; s++) {
        const ringA = ring[s];
        const ringB = ring[s + 1];
        if (!ringA || !ringB) continue;
        segments.push({ a: ringA, b: ringB, nodeId: node.id });
        const near = segmentDistance(point, ringA, ringB);
        candidates.push({
          point: near.point,
          kind: near.t > 0.02 && near.t < 0.98 ? 'path' : 'tangent',
          nodeId: node.id,
          distance: near.distance,
        });
      }
    }
  }
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const s1 = segments[i];
      const s2 = segments[j];
      if (s1 === undefined || s2 === undefined) continue;
      if (s1.nodeId === s2.nodeId) continue;
      const d = (s1.b.x - s1.a.x) * (s2.b.y - s2.a.y) - (s1.b.y - s1.a.y) * (s2.b.x - s2.a.x);
      if (Math.abs(d) < 1e-9) continue;
      const t = ((s2.a.x - s1.a.x) * (s2.b.y - s2.a.y) - (s2.a.y - s1.a.y) * (s2.b.x - s2.a.x)) / d;
      const u = ((s2.a.x - s1.a.x) * (s1.b.y - s1.a.y) - (s2.a.y - s1.a.y) * (s1.b.x - s1.a.x)) / d;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const hit = { x: s1.a.x + t * (s1.b.x - s1.a.x), y: s1.a.y + t * (s1.b.y - s1.a.y) };
      candidates.push({
        point: hit,
        kind: 'intersection',
        nodeId: s1.nodeId,
        distance: Math.hypot(point.x - hit.x, point.y - hit.y),
      });
    }
  }
  // Anchor/intersection/centre snaps win over a marginally closer path
  // point, matching smart-guide behaviour.
  const bonus = { anchor: 4, intersection: 3, centre: 2, tangent: 1, path: 0 } as const;
  const within = candidates
    .filter((c) => c.distance <= tolerance)
    .sort((a, b) => a.distance - bonus[a.kind] - (b.distance - bonus[b.kind]));
  const best = within[0];
  return best ? { point: best.point, kind: best.kind, nodeId: best.nodeId } : null;
}
