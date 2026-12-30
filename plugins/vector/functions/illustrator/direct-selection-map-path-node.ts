import type { VectorDocument, VectorNode } from './model';

export const mapPathNode = (
  doc: VectorDocument,
  nodeId: string,
  update: (node: Extract<VectorNode, { kind: 'path' }>) => VectorNode,
): VectorDocument => {
  const walk = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.id === nodeId && node.kind === 'path') return update(node);
      return node.kind === 'group' ? { ...node, children: walk(node.children) } : node;
    });
  return { ...doc, nodes: walk(doc.nodes) };
};
