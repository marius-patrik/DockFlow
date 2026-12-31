import type { VectorDocument } from './model';

export function breakThread(doc: VectorDocument, fromId: string): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === fromId && n.kind === 'text' ? { ...n, threadNextId: undefined } : n,
    ),
  };
}
