import type { VectorDocument } from './model';
import { mapNodes } from './selection-map-nodes';

/** Delete one segment: open subpath splits; closed subpath opens. */
export function deleteSegment(
  doc: VectorDocument,
  nodeId: string,
  subpathIndex: number,
  segmentIndex: number,
): VectorDocument {
  return mapNodes(doc, (node) => {
    if (node.id !== nodeId || node.kind !== 'path') return node;
    const subpaths = node.subpaths.flatMap((sp, s) => {
      if (s !== subpathIndex) return [sp];
      const n = sp.anchors.length;
      if (sp.closed) {
        const rotated = Array.from(
          { length: n },
          (_, i) => sp.anchors[(segmentIndex + 1 + i) % n],
        ).filter((anchor) => anchor !== undefined);
        return [{ closed: false, anchors: rotated }];
      }
      const left = sp.anchors.slice(0, segmentIndex + 1);
      const right = sp.anchors.slice(segmentIndex + 1);
      return [
        ...(left.length >= 2 ? [{ closed: false, anchors: left }] : []),
        ...(right.length >= 2 ? [{ closed: false, anchors: right }] : []),
      ];
    });
    return { ...node, subpaths };
  });
}
