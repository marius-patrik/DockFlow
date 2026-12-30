import { mapNodesById } from './map-nodes-by-id';
import type { LiveEffect, VectorDocument } from './model';

export function applyEffectToSelection(
  doc: VectorDocument,
  ids: string[],
  effect: LiveEffect,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set(ids), (node) => ({
      ...node,
      appearance: {
        ...node.appearance,
        effects: [...(node.appearance.effects ?? []), structuredClone(effect)],
      },
    })),
  };
}
