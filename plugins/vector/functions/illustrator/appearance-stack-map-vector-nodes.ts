import type { VectorNode } from './model';

export function mapVectorNodes(
  nodes: VectorNode[],
  fn: (node: VectorNode) => VectorNode,
): VectorNode[] {
  return nodes.map((node) => {
    const mapped = fn(node);
    if (mapped.kind === 'group') {
      return { ...mapped, children: mapVectorNodes(mapped.children, fn) };
    }
    return mapped;
  });
}
