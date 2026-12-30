import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import { createLayer } from './create-layer';
import type { LayerDef, VectorDocument, VectorNode } from './model';
import { cloneDoc } from './structure-clone-doc';

/**
 * Paste artwork (copy between documents): with Paste Remembers Layers,
 * source layers are matched by name (created when missing); otherwise
 * everything lands on the active layer. Returns pasted node ids too.
 */
export function pasteNodes(
  doc: VectorDocument,
  nodes: VectorNode[],
  sourceLayers: LayerDef[] = [],
): { document: VectorDocument; nodeIds: string[] } {
  let next = cloneDoc(doc);
  const layerMap = new Map<string, string>();
  if (next.pasteRemembersLayers) {
    for (const source of sourceLayers) {
      const existing = next.layers.find((l) => l.name === source.name);
      if (existing) layerMap.set(source.id, existing.id);
      else {
        next = createLayer(next, { name: source.name, template: source.template });
        layerMap.set(source.id, next.activeLayerId);
      }
    }
  }
  const nodeIds: string[] = [];
  for (const node of nodes) {
    const copy = cloneNodeWithNewIds(node);
    copy.layerId = (node.layerId ? layerMap.get(node.layerId) : undefined) ?? next.activeLayerId;
    nodeIds.push(copy.id);
    next.nodes.push(copy);
  }
  return { document: next, nodeIds };
}
