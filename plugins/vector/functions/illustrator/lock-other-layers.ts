import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function lockOtherLayers(doc: VectorDocument, id: string): VectorDocument {
  const othersUnlocked = doc.layers.some((l) => l.id !== id && !l.locked);
  const next = cloneDoc(doc);
  for (const layer of next.layers)
    if (layer.id !== id) layer.locked = othersUnlocked ? true : layer.template;
  return next;
}
