import type { Rect } from './artboard-view';
import { nodeBounds, type VectorDocument } from './model';
import { rectContains } from './rect-contains';
import { selectableTopLevel } from './selectable-top-level';
import type { AnchorRef } from './selection';
import { anchorsWhere } from './selection-anchors-where';
import { rectsIntersect } from './selection-rects-intersect';

/** Marquee: objects intersecting (or contained by) the rect, or anchors in it. */
export function marqueeSelect(
  doc: VectorDocument,
  rect: Rect,
  mode: 'objects' | 'anchors' = 'objects',
  contain = false,
): { nodeIds: string[]; anchors: AnchorRef[] } {
  if (mode === 'anchors') return anchorsWhere(doc, (p) => rectContains(rect, p));
  const selectable = new Set(selectableTopLevel(doc));
  const nodeIds = doc.nodes
    .filter((n) => {
      if (!selectable.has(n.id)) return false;
      const b = nodeBounds(n);
      return contain
        ? rectContains(rect, { x: b.x, y: b.y }) &&
            rectContains(rect, { x: b.x + b.width, y: b.y + b.height })
        : rectsIntersect(b, rect);
    })
    .map((n) => n.id);
  return { nodeIds, anchors: [] };
}
