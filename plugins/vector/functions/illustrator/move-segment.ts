import { mapPathNode } from './direct-selection-map-path-node';
import type { Vec, VectorDocument } from './model';
import type { AnchorRef } from './selection';

/** Drag a segment: both endpoints and their handles move together. */
export function moveSegment(
  doc: VectorDocument,
  ref: AnchorRef,
  dx: number,
  dy: number,
): VectorDocument {
  return mapPathNode(doc, ref.nodeId, (node) => ({
    ...node,
    subpaths: node.subpaths.map((sp, s) => {
      if (s !== ref.subpath || sp.anchors.length < 2) return sp;
      const endIndex = ref.anchor + 1 < sp.anchors.length ? ref.anchor + 1 : sp.closed ? 0 : -1;
      if (endIndex < 0) return sp;
      const shift = (v?: Vec): Vec | undefined => (v ? { x: v.x + dx, y: v.y + dy } : undefined);
      return {
        ...sp,
        anchors: sp.anchors.map((anchor, i) =>
          i === ref.anchor || i === endIndex
            ? {
                ...anchor,
                point: { x: anchor.point.x + dx, y: anchor.point.y + dy },
                inHandle: shift(anchor.inHandle),
                outHandle: shift(anchor.outHandle),
              }
            : anchor,
        ),
      };
    }),
  }));
}
