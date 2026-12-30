import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import { layerById } from './layer-by-id';
import { layerNodes } from './layer-nodes';
import { type LayerDef, newId, type VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function duplicateLayer(doc: VectorDocument, id: string): VectorDocument {
  const source = layerById(doc, id);
  if (!source) return doc;
  const next = cloneDoc(doc);
  const copy: LayerDef = {
    ...structuredClone(source),
    id: newId('layer'),
    name: `${source.name} copy`,
  };
  next.layers.splice(next.layers.findIndex((l) => l.id === id) + 1, 0, copy);
  for (const node of layerNodes(doc, id)) {
    const cloned = cloneNodeWithNewIds(node);
    cloned.layerId = copy.id;
    next.nodes.push(cloned);
  }
  next.activeLayerId = copy.id;
  return next;
}
