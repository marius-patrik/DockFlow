import { mapNodesById } from './map-nodes-by-id';
import type { VectorDocument } from './model';

export function moveEffect(
  doc: VectorDocument,
  nodeId: string,
  effectId: string,
  direction: -1 | 1,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set([nodeId]), (node) => {
      const effects = [...(node.appearance.effects ?? [])];
      const index = effects.findIndex((effect) => effect.id === effectId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= effects.length) return node;
      const currentEffect = effects[index];
      const targetEffect = effects[target];
      if (!currentEffect || !targetEffect) return node;
      effects[index] = targetEffect;
      effects[target] = currentEffect;
      return { ...node, appearance: { ...node.appearance, effects } };
    }),
  };
}
