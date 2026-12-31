import { mapNodesById } from './map-nodes-by-id';
import type { LiveEffect, VectorDocument } from './model';

export function updateEffect(
  doc: VectorDocument,
  nodeId: string,
  effectId: string,
  patch: Record<string, unknown>,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set([nodeId]), (node) => ({
      ...node,
      appearance: {
        ...node.appearance,
        effects: (node.appearance.effects ?? []).map((effect) =>
          effect.id === effectId ? ({ ...effect, ...patch, id: effect.id } as LiveEffect) : effect,
        ),
      },
    })),
  };
}
