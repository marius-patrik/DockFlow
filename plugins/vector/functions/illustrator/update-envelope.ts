import type { EnvelopeSpec, VectorDocument } from './model';

export function updateEnvelope(
  doc: VectorDocument,
  id: string,
  patch: Partial<EnvelopeSpec>,
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.kind === 'group' && node.envelope && node.id === id
        ? { ...node, envelope: { ...node.envelope, ...patch } }
        : node,
    ),
  };
}
