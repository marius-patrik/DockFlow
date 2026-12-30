import type { VectorDocument, VectorNode } from '../model';

/** Set alt text / decorative / hyperlink on one object (Attributes). */
export function setObjectWebAttributes(
  doc: VectorDocument,
  nodeId: string,
  attrs: {
    altText?: string | undefined;
    decorative?: boolean | undefined;
    hyperlink?: string | undefined;
  },
): VectorDocument {
  const map = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.id === nodeId) return { ...node, ...attrs } as VectorNode;
      if (node.kind === 'group') return { ...node, children: map(node.children) };
      return node;
    });
  return { ...doc, nodes: map(doc.nodes) };
}
