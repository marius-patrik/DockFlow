import type { AppearanceTarget } from './appearance-stack';
import { mapVectorNodes } from './appearance-stack-map-vector-nodes';
import type { Appearance, VectorDocument } from './model';

export function setAppearanceTarget(
  doc: VectorDocument,
  target: Pick<AppearanceTarget, 'kind' | 'id'>,
  appearance: Appearance,
): VectorDocument {
  if (target.kind === 'layer') {
    return {
      ...doc,
      layers: doc.layers.map((layer) =>
        layer.id === target.id ? { ...layer, appearance } : layer,
      ),
    };
  }
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) =>
      node.id === target.id ? { ...node, appearance } : node,
    ),
  };
}
