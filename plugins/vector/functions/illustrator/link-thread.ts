import type { VectorDocument } from './model';

/** Link two area-text nodes into a thread (overflow flows first → second). */
export function linkThread(doc: VectorDocument, fromId: string, toId: string): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === fromId && n.kind === 'text' ? { ...n, threadNextId: toId } : n,
    ),
  };
}
