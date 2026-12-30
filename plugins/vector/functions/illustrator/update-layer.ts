import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { LayerDef, VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function updateLayer(
  doc: VectorDocument,
  id: string,
  patch: PartialUndefined<LayerDef>,
): VectorDocument {
  const next = cloneDoc(doc);
  const layer = next.layers.find((l) => l.id === id);
  if (!layer) return doc;
  Object.assign(layer, omitUndefined(patch));
  layer.dimImages = Math.max(0, Math.min(100, layer.dimImages));
  if (layer.template) layer.print = false;
  return next;
}
