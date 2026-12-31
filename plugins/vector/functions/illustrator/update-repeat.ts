import type { RepeatSpec, VectorDocument } from './model';

export function updateRepeat(
  doc: VectorDocument,
  id: string,
  patch: Partial<RepeatSpec>,
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.kind === 'group' && node.repeat && node.id === id
        ? { ...node, repeat: { ...node.repeat, ...patch } }
        : node,
    ),
  };
}
