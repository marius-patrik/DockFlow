import { layerById } from './layer-by-id';
import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function sendToLayer(
  doc: VectorDocument,
  nodeIds: string[],
  layerId: string,
): VectorDocument {
  if (!layerById(doc, layerId)) return doc;
  const next = cloneDoc(doc);
  next.nodes = next.nodes.map((n) => (nodeIds.includes(n.id) ? { ...n, layerId } : n));
  next.activeLayerId = layerId;
  return next;
}
