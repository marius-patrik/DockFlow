import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function lockAllAbove(doc: VectorDocument, nodeId: string): VectorDocument {
  const index = doc.nodes.findIndex((n) => n.id === nodeId);
  if (index < 0) return doc;
  const next = cloneDoc(doc);
  next.nodes = next.nodes.map((n, i) => (i > index ? { ...n, locked: true } : n));
  return next;
}
