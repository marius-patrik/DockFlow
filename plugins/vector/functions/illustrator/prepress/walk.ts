import type { VectorNode } from '../model';

export function walk(nodes: VectorNode[], visit: (node: VectorNode) => void): void {
  for (const node of nodes) {
    visit(node);
    if (node.kind === 'group') {
      walk(node.children, visit);
      if (node.opacityMask) walk(node.opacityMask.nodes, visit);
    }
  }
}
