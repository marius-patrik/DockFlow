import { mapVectorNodes } from './appearance-stack-map-vector-nodes';
import { cloneAppearance } from './clone-appearance';
import { findVectorNode } from './find-vector-node';
import { type GraphicStyle, newId, type VectorDocument } from './model';

export function createGraphicStyle(
  doc: VectorDocument,
  nodeId: string,
  name?: string,
): VectorDocument {
  const node = findVectorNode(doc.nodes, nodeId);
  if (!node) return doc;
  const style: GraphicStyle = {
    id: newId('style'),
    name: name?.trim() || `Style ${doc.graphicStyles.length + 1}`,
    appearance: cloneAppearance(node.appearance),
    applyScope: 'replace',
  };
  style.appearance.graphicStyleId = undefined;
  return {
    ...doc,
    graphicStyles: [...doc.graphicStyles, style],
    nodes: mapVectorNodes(doc.nodes, (entry) =>
      entry.id === nodeId
        ? { ...entry, appearance: { ...entry.appearance, graphicStyleId: style.id } }
        : entry,
    ),
  };
}
