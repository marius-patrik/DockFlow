import type { VectorDocument } from './model';
import { mapNodes } from './selection-map-nodes';

export const hideSelected = (doc: VectorDocument, ids: string[]): VectorDocument => {
  const set = new Set(ids);
  return mapNodes(doc, (n) => (set.has(n.id) ? { ...n, visible: false } : n));
};
