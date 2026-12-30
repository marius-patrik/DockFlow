import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

/** Alt-click eye / lock: isolate one layer, restore by toggling again. */
export function isolateLayerVisibility(doc: VectorDocument, id: string): VectorDocument {
  const othersVisible = doc.layers.some((l) => l.id !== id && l.visible);
  const next = cloneDoc(doc);
  for (const layer of next.layers) layer.visible = othersVisible ? layer.id === id : true;
  return next;
}
