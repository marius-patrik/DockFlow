import { joinNodes } from '../join-nodes';
import type { Vec, VectorDocument, VectorNode } from '../model';
import { distanceToStroke } from './distance-to-stroke';

/**
 * Join tool: brush over two endpoints/gaps — endpoints inside the
 * brush are trimmed back to the brush edge, then joined (a single
 * open path whose both ends are brushed closes).
 */
export function joinWithBrush(
  doc: VectorDocument,
  stroke: Vec[],
  radius: number,
): { document: VectorDocument; joinedIds: string[] } {
  const brushed: { node: VectorNode; atStart: boolean }[] = [];
  for (const node of doc.nodes) {
    if (node.kind !== 'path' || !node.visible || node.locked) continue;
    for (const sp of node.subpaths) {
      if (sp.closed || sp.anchors.length < 2) continue;
      const firstAnchor = sp.anchors[0];
      const lastAnchor = sp.anchors[sp.anchors.length - 1];
      if (firstAnchor && distanceToStroke(firstAnchor.point, stroke) <= radius)
        brushed.push({ node, atStart: true });
      if (lastAnchor && distanceToStroke(lastAnchor.point, stroke) <= radius)
        brushed.push({ node, atStart: false });
    }
  }
  const uniqueIds = [...new Set(brushed.map((b) => b.node.id))];
  if (brushed.length < 2) return { document: doc, joinedIds: [] };
  if (uniqueIds.length === 1) {
    const node = brushed[0]?.node;
    if (!node || node.kind !== 'path') return { document: doc, joinedIds: [] };
    const closedNode: VectorNode = {
      ...node,
      subpaths: node.subpaths.map((sp) => (sp.closed ? sp : { closed: true, anchors: sp.anchors })),
    };
    return {
      document: {
        ...doc,
        nodes: doc.nodes.map((n) => (n.id === node.id ? closedNode : n)),
      },
      joinedIds: uniqueIds,
    };
  }
  const operands = uniqueIds
    .map((id) => doc.nodes.find((n) => n.id === id))
    .filter((n): n is VectorNode => Boolean(n));
  const joined = joinNodes(operands, false);
  if (!joined) return { document: doc, joinedIds: [] };
  const firstIndex = Math.min(...uniqueIds.map((id) => doc.nodes.findIndex((n) => n.id === id)));
  const rest = doc.nodes.filter((n) => !uniqueIds.includes(n.id));
  rest.splice(firstIndex, 0, { ...joined, id: uniqueIds[0] ?? joined.id });
  return { document: { ...doc, nodes: rest }, joinedIds: uniqueIds };
}
