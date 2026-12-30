import { newId, type VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function captureLayerComp(doc: VectorDocument, name: string): VectorDocument {
  const next = cloneDoc(doc);
  next.layerComps.push({
    id: newId('comp'),
    name,
    visibility: Object.fromEntries(next.layers.map((l) => [l.id, l.visible])),
    nodeVisibility: Object.fromEntries(next.nodes.map((n) => [n.id, n.visible])),
  });
  return next;
}
