import { layerById } from './layer-by-id';
import { layerNodes } from './layer-nodes';
import type { VectorDocument } from './model';

/** Target-circle state: targeted layer + whether it carries appearance. */
export function layerTargetState(doc: VectorDocument, layerId: string) {
  const layer = layerById(doc, layerId);
  return {
    targeted: doc.activeLayerId === layerId,
    hasAppearance: Boolean(
      layer?.appearance &&
        (layer.appearance.items.length > 0 ||
          (layer.appearance.effects?.length ?? 0) > 0 ||
          layer.appearance.opacity < 1),
    ),
    nodeCount: layerNodes(doc, layerId).length,
  };
}
