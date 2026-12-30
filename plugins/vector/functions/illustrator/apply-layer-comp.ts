import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function applyLayerComp(doc: VectorDocument, compId: string): VectorDocument {
  const comp = doc.layerComps.find((c) => c.id === compId);
  if (!comp) return doc;
  const next = cloneDoc(doc);
  for (const layer of next.layers) {
    const visible = comp.visibility[layer.id];
    if (visible !== undefined) layer.visible = visible;
  }
  next.nodes = next.nodes.map((n) => {
    const visible = comp.nodeVisibility[n.id];
    return visible === undefined ? n : { ...n, visible };
  });
  return next;
}
