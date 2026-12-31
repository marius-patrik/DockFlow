import type { VectorDocument } from './model';

/** Reverse Spine / Reverse Front to Back / Replace Spine. */
export function reverseBlend(
  doc: VectorDocument,
  id: string,
  what: 'spine' | 'front-to-back',
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) => {
      if (node.kind !== 'group' || !node.blend || node.id !== id) return node;
      if (what === 'front-to-back') return { ...node, children: [...node.children].reverse() };
      return { ...node, blend: { ...node.blend, reverseSpine: !node.blend.reverseSpine } };
    }),
  };
}
