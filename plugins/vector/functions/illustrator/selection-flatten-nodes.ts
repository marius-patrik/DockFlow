import { effectiveLayerState } from './effective-layer-state';
import type { VectorDocument, VectorNode } from './model';
import type { FlatNode } from './selection';

/** Every node in paint order with ancestry + effective selectable state. */
export function flattenNodes(doc: VectorDocument): FlatNode[] {
  const out: FlatNode[] = [];
  const walk = (nodes: VectorNode[], ancestors: string[], parentOk: boolean) => {
    for (const node of nodes) {
      const layer = ancestors.length === 0 ? effectiveLayerState(doc, node.layerId) : null;
      const selectable =
        parentOk && node.visible && !node.locked && (!layer || (layer.visible && !layer.locked));
      out.push({ node, ancestors, selectable });
      if (node.kind === 'group') walk(node.children, [...ancestors, node.id], selectable);
    }
  };
  walk(doc.nodes, [], true);
  return out;
}
