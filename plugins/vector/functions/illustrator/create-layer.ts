import { defaultLayer, newId, type VectorDocument } from './model';
import { LAYER_COLORS } from './structure';
import { cloneDoc } from './structure-clone-doc';

export function createLayer(
  doc: VectorDocument,
  options: {
    name?: string | undefined;
    parentId?: string | undefined;
    template?: boolean | undefined;
  } = {},
): VectorDocument {
  const next = cloneDoc(doc);
  const layer = defaultLayer(
    newId('layer'),
    options.name ?? `${options.parentId ? 'Sublayer' : 'Layer'} ${next.layers.length + 1}`,
  );
  layer.parentId = options.parentId;
  layer.color = LAYER_COLORS[next.layers.length % LAYER_COLORS.length] ?? LAYER_COLORS[0];
  if (options.template) {
    layer.template = true;
    layer.locked = true;
    layer.print = false;
  }
  const parentIndex = options.parentId
    ? next.layers.findIndex((l) => l.id === options.parentId)
    : -1;
  next.layers.splice(parentIndex + 1, 0, layer);
  next.activeLayerId = layer.id;
  return next;
}
