import { effectiveLayerState } from '@dockflow/plugin-vector/functions/illustrator/effective-layer-state';
import {
  nodeBounds,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';

export function hitNode(doc: VectorDocument, point: Vec): VectorNode | null {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const node = doc.nodes[i];
    if (!node || !node.visible || node.locked) continue;
    const layerState = effectiveLayerState(doc, node.layerId);
    if (!layerState.visible || layerState.locked) continue;
    const b = nodeBounds(node);
    if (point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height) {
      return node;
    }
  }
  return null;
}
