import { mapVectorNodes } from './appearance-stack-map-vector-nodes';
import { cloneAppearance } from './clone-appearance';
import { findVectorNode } from './find-vector-node';
import { newId, type VectorDocument } from './model';

/** Copy a whole appearance onto another object (eyedropper pick). */
export function copyAppearanceToNode(
  doc: VectorDocument,
  sourceNodeId: string,
  targetNodeId: string,
): VectorDocument {
  const source = findVectorNode(doc.nodes, sourceNodeId);
  if (!source) return doc;
  const appearance = cloneAppearance(source.appearance);
  appearance.items = appearance.items.map((item) => ({ ...item, id: newId(item.kind) }));
  appearance.effects = (appearance.effects ?? []).map((effect) => ({
    ...effect,
    id: newId('effect'),
  }));
  appearance.stackOrder = undefined;
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) =>
      node.id === targetNodeId ? { ...node, appearance } : node,
    ),
  };
}
