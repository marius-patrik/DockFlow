import type { DirectHit } from './direct-selection';
import { flattenSubpath, type Vec, type VectorDocument, type VectorNode } from './model';
import { flattenNodes } from './selection-flatten-nodes';

const segmentDistance = (p: Vec, a: Vec, b: Vec): { distance: number; point: Vec } => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq))
    : 0;
  const point = { x: a.x + dx * t, y: a.y + dy * t };
  return { distance: Math.hypot(p.x - point.x, p.y - point.y), point };
};

/** Selectable path nodes in paint order (direct selection's universe). */
const selectablePaths = (doc: VectorDocument): Extract<VectorNode, { kind: 'path' }>[] =>
  flattenNodes(doc)
    .filter((f) => f.selectable && f.node.kind === 'path')
    .map((f) => f.node as Extract<VectorNode, { kind: 'path' }>);

/**
 * Nearest editable part under the pointer: anchors and direction
 * handles win over segments at comparable distance (Illustrator grabs
 * the point before the path), topmost artwork wins ties.
 */
export function directHitTest(
  doc: VectorDocument,
  point: Vec,
  tolerance: number,
): DirectHit | null {
  const hits: (DirectHit & { order: number })[] = [];
  selectablePaths(doc).forEach((node, order) => {
    node.subpaths.forEach((sp, s) => {
      sp.anchors.forEach((anchor, i) => {
        const ref = { nodeId: node.id, subpath: s, anchor: i };
        const anchorDistance = Math.hypot(point.x - anchor.point.x, point.y - anchor.point.y);
        if (anchorDistance <= tolerance)
          hits.push({ kind: 'anchor', ref, point: anchor.point, distance: anchorDistance, order });
        for (const [kind, handle] of [
          ['handle-in', anchor.inHandle],
          ['handle-out', anchor.outHandle],
        ] as const) {
          if (!handle) continue;
          const distance = Math.hypot(point.x - handle.x, point.y - handle.y);
          if (distance <= tolerance) hits.push({ kind, ref, point: handle, distance, order });
        }
        const next = sp.anchors[i + 1] ?? (sp.closed ? sp.anchors[0] : undefined);
        if (!next || next === anchor) return;
        // Measure against the flattened curve so curved segments hit
        // where they are drawn, not on the chord.
        const ring = flattenSubpath({ closed: false, anchors: [anchor, next] }, 16);
        for (let k = 0; k + 1 < ring.length; k++) {
          const ringA = ring[k];
          const ringB = ring[k + 1];
          if (!ringA || !ringB) continue;
          const near = segmentDistance(point, ringA, ringB);
          if (near.distance <= tolerance)
            hits.push({ kind: 'segment', ref, point: near.point, distance: near.distance, order });
        }
      });
    });
  });
  if (hits.length === 0) return null;
  const rank = (hit: DirectHit) => (hit.kind === 'segment' ? 1 : 0);
  hits.sort((a, b) => rank(a) - rank(b) || a.distance - b.distance || b.order - a.order);
  const topHit = hits[0];
  if (!topHit) return null;
  const { order: _order, ...best } = topHit;
  return best;
}
