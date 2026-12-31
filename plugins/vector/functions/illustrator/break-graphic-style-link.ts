import { mapVectorNodes } from './appearance-stack-map-vector-nodes';
import type { VectorDocument } from './model';

export function breakGraphicStyleLink(doc: VectorDocument, nodeId: string): VectorDocument {
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) =>
      node.id === nodeId
        ? { ...node, appearance: { ...node.appearance, graphicStyleId: undefined } }
        : node,
    ),
  };
}
