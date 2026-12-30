import type { Vec, VectorDocument } from './model';
import type { AnchorRef } from './selection';
import { mapNodes } from './selection-map-nodes';

/** Move direct-selected anchors (and their handles) by a delta. */
export function moveAnchors(
  doc: VectorDocument,
  refs: AnchorRef[],
  dx: number,
  dy: number,
): VectorDocument {
  const byNode = new Map<string, Set<string>>();
  for (const ref of refs) {
    const set = byNode.get(ref.nodeId) ?? new Set<string>();
    set.add(`${ref.subpath}:${ref.anchor}`);
    byNode.set(ref.nodeId, set);
  }
  const shift = (v?: Vec): Vec | undefined => (v ? { x: v.x + dx, y: v.y + dy } : undefined);
  return mapNodes(doc, (node) => {
    const set = byNode.get(node.id);
    if (!set || node.kind !== 'path') return node;
    return {
      ...node,
      subpaths: node.subpaths.map((sp, s) => ({
        ...sp,
        anchors: sp.anchors.map((a, i) =>
          set.has(`${s}:${i}`)
            ? {
                ...a,
                point: { x: a.point.x + dx, y: a.point.y + dy },
                inHandle: shift(a.inHandle),
                outHandle: shift(a.outHandle),
              }
            : a,
        ),
      })),
    };
  });
}
