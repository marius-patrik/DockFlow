import { mapNodes } from './automation-map-nodes';
import type { VectorDocument, VectorNode } from './model';

export function findNode(doc: VectorDocument, id: string): VectorNode | null {
  let found: VectorNode | null = null;
  mapNodes(doc.nodes, (node) => {
    if (node.id === id) found = node;
    return node;
  });
  return found;
}
