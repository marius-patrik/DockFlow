import type { VectorDocument, VectorNode } from './model';

export function symbolInstanceCount(doc: VectorDocument, symbolId: string): number {
  let count = 0;
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'symbol' && node.symbolId === symbolId) count++;
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return count;
}
