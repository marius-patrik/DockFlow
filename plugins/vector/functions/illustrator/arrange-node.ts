import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function arrangeNode(
  doc: VectorDocument,
  nodeId: string,
  direction: 'front' | 'forward' | 'backward' | 'back',
): VectorDocument {
  const next = cloneDoc(doc);
  const index = next.nodes.findIndex((n) => n.id === nodeId);
  if (index < 0) return doc;
  const [node] = next.nodes.splice(index, 1);
  if (!node) return doc;
  const target =
    direction === 'front'
      ? next.nodes.length
      : direction === 'back'
        ? 0
        : Math.max(0, Math.min(next.nodes.length, index + (direction === 'forward' ? 1 : -1)));
  next.nodes.splice(target, 0, node);
  return next;
}
