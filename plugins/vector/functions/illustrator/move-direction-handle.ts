import { mapPathNode } from './direct-selection-map-path-node';
import type { Vec, VectorDocument } from './model';
import type { AnchorRef } from './selection';

/**
 * Drag one direction handle. On a smooth anchor the opposite handle
 * reflects through the anchor point (preserving its own length) unless
 * `breakHandles` (Alt) converts the point to a corner.
 */
export function moveDirectionHandle(
  doc: VectorDocument,
  ref: AnchorRef,
  which: 'in' | 'out',
  to: Vec,
  options: { breakHandles?: boolean | undefined } = {},
): VectorDocument {
  return mapPathNode(doc, ref.nodeId, (node) => ({
    ...node,
    subpaths: node.subpaths.map((sp, s) =>
      s !== ref.subpath
        ? sp
        : {
            ...sp,
            anchors: sp.anchors.map((anchor, i) => {
              if (i !== ref.anchor) return anchor;
              const next = { ...anchor };
              if (which === 'in') next.inHandle = to;
              else next.outHandle = to;
              if (options.breakHandles) {
                next.smooth = false;
                return next;
              }
              if (anchor.smooth) {
                const opposite = which === 'in' ? anchor.outHandle : anchor.inHandle;
                if (opposite) {
                  const length = Math.hypot(
                    opposite.x - anchor.point.x,
                    opposite.y - anchor.point.y,
                  );
                  const dragged = Math.hypot(to.x - anchor.point.x, to.y - anchor.point.y);
                  const reflected =
                    dragged > 0
                      ? {
                          x: anchor.point.x - ((to.x - anchor.point.x) / dragged) * length,
                          y: anchor.point.y - ((to.y - anchor.point.y) / dragged) * length,
                        }
                      : opposite;
                  if (which === 'in') next.outHandle = reflected;
                  else next.inHandle = reflected;
                }
              }
              return next;
            }),
          },
    ),
  }));
}
