import type { VectorDocument, VectorNode } from './model';

export function collectNodes(doc: VectorDocument): VectorNode[] {
  const out: VectorNode[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      out.push(node);
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return out;
}
