import type { VectorNode } from './model';

export function mapNodesById(
  nodes: VectorNode[],
  ids: Set<string>,
  fn: (node: VectorNode) => VectorNode,
): VectorNode[] {
  return nodes.map((node) => {
    if (ids.has(node.id)) return fn(node);
    if (node.kind === 'group') return { ...node, children: mapNodesById(node.children, ids, fn) };
    return node;
  });
}
