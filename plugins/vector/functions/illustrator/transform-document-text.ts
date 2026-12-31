import type { VectorDocument } from './model';

export function transformDocumentText(
  doc: VectorDocument,
  fn: (text: string) => string,
  nodeIds?: string[],
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.kind === 'text' && (!nodeIds || nodeIds.includes(node.id))
        ? { ...node, text: fn(node.text), glyphSubpaths: undefined }
        : node,
    ),
  };
}
