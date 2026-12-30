import { mapVectorNodes } from './appearance-stack-map-vector-nodes';
import type { VectorDocument } from './model';

export function deleteGraphicStyle(doc: VectorDocument, styleId: string): VectorDocument {
  return {
    ...doc,
    graphicStyles: doc.graphicStyles.filter((style) => style.id !== styleId),
    nodes: mapVectorNodes(doc.nodes, (node) =>
      node.appearance.graphicStyleId === styleId
        ? { ...node, appearance: { ...node.appearance, graphicStyleId: undefined } }
        : node,
    ),
  };
}
