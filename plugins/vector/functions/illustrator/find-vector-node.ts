import type { VectorNode } from './model';

export function findVectorNode(nodes: VectorNode[], id: string): VectorNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.kind === 'group') {
      const found = findVectorNode(node.children, id);
      if (found) return found;
    }
  }
  return null;
}
