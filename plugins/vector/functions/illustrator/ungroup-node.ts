import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function ungroupNode(doc: VectorDocument, nodeId: string): VectorDocument {
  const group = doc.nodes.find((n) => n.id === nodeId && n.kind === 'group');
  if (group?.kind !== 'group') return doc;
  const next = cloneDoc(doc);
  const index = next.nodes.findIndex((n) => n.id === nodeId);
  const children = structuredClone(group.children).map((child) => ({
    ...child,
    layerId: group.layerId ?? next.activeLayerId,
  }));
  next.nodes.splice(index, 1, ...children);
  return next;
}
