import type { BlendSpec, VectorDocument } from './model';

export function updateBlend(
  doc: VectorDocument,
  id: string,
  patch: Partial<BlendSpec>,
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.kind === 'group' && node.blend && node.id === id
        ? { ...node, blend: { ...node.blend, ...patch } }
        : node,
    ),
  };
}
