import { createLayer } from './create-layer';
import type { VectorDocument } from './model';
import { sendToLayer } from './send-to-layer';

export function collectInNewLayer(doc: VectorDocument, nodeIds: string[]): VectorDocument {
  if (nodeIds.length === 0) return doc;
  const withLayer = createLayer(doc, { name: 'Collected artwork' });
  return sendToLayer(withLayer, nodeIds, withLayer.activeLayerId);
}
