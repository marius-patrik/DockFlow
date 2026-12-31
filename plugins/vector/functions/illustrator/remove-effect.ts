import { mapNodesById } from './map-nodes-by-id';
import type { VectorDocument } from './model';

export function removeEffect(
  doc: VectorDocument,
  nodeId: string,
  effectId: string,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set([nodeId]), (node) => ({
      ...node,
      appearance: {
        ...node.appearance,
        effects: (node.appearance.effects ?? []).filter((effect) => effect.id !== effectId),
      },
    })),
  };
}
