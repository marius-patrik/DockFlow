import type { Vec, VectorDocument } from './model';
import type { AnchorRef } from './selection';
import { flattenNodes } from './selection-flatten-nodes';

export function anchorsWhere(
  doc: VectorDocument,
  test: (p: Vec) => boolean,
): { nodeIds: string[]; anchors: AnchorRef[] } {
  const anchors: AnchorRef[] = [];
  for (const { node, selectable } of flattenNodes(doc)) {
    if (!selectable || node.kind !== 'path') continue;
    node.subpaths.forEach((sp, s) => {
      sp.anchors.forEach((a, i) => {
        if (test(a.point)) anchors.push({ nodeId: node.id, subpath: s, anchor: i });
      });
    });
  }
  return { nodeIds: [...new Set(anchors.map((a) => a.nodeId))], anchors };
}
