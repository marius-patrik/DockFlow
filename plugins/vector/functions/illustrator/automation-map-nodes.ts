import type { VectorNode } from './model';

export function mapNodes(nodes: VectorNode[], fn: (node: VectorNode) => VectorNode): VectorNode[] {
  return nodes.map((node) => {
    const next = fn(node);
    return next.kind === 'group' ? { ...next, children: mapNodes(next.children, fn) } : next;
  });
}
