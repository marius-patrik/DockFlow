import { nodeBounds, type Vec, type VectorDocument } from './model';
import { pointInPolygon } from './point-in-polygon';
import { selectableTopLevel } from './selectable-top-level';
import type { AnchorRef } from './selection';
import { anchorsWhere } from './selection-anchors-where';

/** Lasso: freeform polygon over objects (bounds centre) or anchors. */
export function lassoSelect(
  doc: VectorDocument,
  polygon: Vec[],
  mode: 'objects' | 'anchors' = 'objects',
): { nodeIds: string[]; anchors: AnchorRef[] } {
  if (polygon.length < 3) return { nodeIds: [], anchors: [] };
  if (mode === 'anchors') return anchorsWhere(doc, (p) => pointInPolygon(p, polygon));
  const selectable = new Set(selectableTopLevel(doc));
  const nodeIds = doc.nodes
    .filter((n) => {
      if (!selectable.has(n.id)) return false;
      const b = nodeBounds(n);
      const corners: Vec[] = [
        { x: b.x, y: b.y },
        { x: b.x + b.width, y: b.y },
        { x: b.x + b.width, y: b.y + b.height },
        { x: b.x, y: b.y + b.height },
        { x: b.x + b.width / 2, y: b.y + b.height / 2 },
      ];
      return corners.some((c) => pointInPolygon(c, polygon));
    })
    .map((n) => n.id);
  return { nodeIds, anchors: [] };
}
