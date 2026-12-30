import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import { createLayer } from './create-layer';
import { layerNodes } from './layer-nodes';
import type { VectorDocument } from './model';
import { sendToLayer } from './send-to-layer';
import { cloneDoc } from './structure-clone-doc';

/**
 * Release to Layers: sequence = one object per sublayer; build = each
 * sublayer cumulatively adds one object (animation build-up export).
 */
export function releaseToLayers(
  doc: VectorDocument,
  layerId: string,
  mode: 'sequence' | 'build' = 'sequence',
): VectorDocument {
  const nodes = layerNodes(doc, layerId);
  if (nodes.length === 0) return doc;
  let next = cloneDoc(doc);
  const created: string[] = [];
  nodes.forEach((node, index) => {
    next = createLayer(next, { name: node.name, parentId: layerId });
    created.push(next.activeLayerId);
    if (mode === 'sequence') {
      next = sendToLayer(next, [node.id], next.activeLayerId);
    } else {
      for (const earlier of nodes.slice(0, index + 1)) {
        const copy = cloneNodeWithNewIds(earlier);
        copy.layerId = next.activeLayerId;
        next.nodes.push(copy);
      }
    }
  });
  if (mode === 'build') next.nodes = next.nodes.filter((n) => n.layerId !== layerId);
  next.activeLayerId = created[0] ?? layerId;
  return next;
}
