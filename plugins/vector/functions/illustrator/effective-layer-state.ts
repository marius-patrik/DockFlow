import { layerById } from './layer-by-id';
import type { LayerDef, VectorDocument } from './model';

/** Ancestor chain state: hidden/locked/template ancestors govern children. */
export function effectiveLayerState(doc: VectorDocument, layerId?: string) {
  let layer = layerById(doc, layerId) ?? doc.layers[0];
  let visible = true;
  let locked = false;
  let template = false;
  let print = true;
  let outline = doc.viewPrefs.outlinePreview;
  const seen = new Set<string>();
  while (layer && !seen.has(layer.id)) {
    seen.add(layer.id);
    visible = visible && layer.visible && layer.preview;
    locked = locked || layer.locked || layer.template;
    template = template || layer.template;
    print = print && layer.print && !layer.template;
    outline = outline || layer.outline;
    layer = layer.parentId ? (layerById(doc, layer.parentId) as LayerDef) : (undefined as never);
  }
  const own = layerById(doc, layerId) ?? doc.layers[0];
  return {
    visible,
    locked,
    template,
    print,
    outline,
    color: own?.color ?? '#4f8ff7',
    dimImages: own?.dimImages ?? 50,
  };
}
