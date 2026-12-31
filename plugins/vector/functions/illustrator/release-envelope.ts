import type { VectorDocument } from './model';

/** Release: contents return as plain artwork, envelope discarded. */
export function releaseEnvelope(doc: VectorDocument, ids: string[]): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.flatMap((node) =>
      node.kind === 'group' && node.envelope && ids.includes(node.id) ? node.children : [node],
    ),
  };
}
