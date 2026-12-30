import type { VectorDocument, VectorNode } from '../model';

export function usedBrushIds(doc: VectorDocument): Set<string> {
  const used = new Set<string>();
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      for (const item of node.appearance.items) if (item.brushId) used.add(item.brushId);
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return used;
}
