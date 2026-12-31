import type { VectorDocument, VectorNode } from './model';

export const mapNodes = (
  doc: VectorDocument,
  fn: (node: VectorNode, topLevel: boolean) => VectorNode,
): VectorDocument => {
  const walk = (nodes: VectorNode[], top: boolean): VectorNode[] =>
    nodes.map((node) => {
      const mapped = fn(node, top);
      return mapped.kind === 'group'
        ? { ...mapped, children: walk(mapped.children, false) }
        : mapped;
    });
  return { ...doc, nodes: walk(doc.nodes, true) };
};
