import { layerNodes } from './layer-nodes';
import type { VectorDocument } from './model';
import type { LayerTreeRow } from './structure';

export function layerTree(doc: VectorDocument, selectedIds: string[] = []): LayerTreeRow[] {
  const rows: LayerTreeRow[] = [];
  const walk = (parentId: string | undefined, depth: number) => {
    for (const layer of doc.layers.filter((l) => l.parentId === parentId)) {
      const nodes = layerNodes(doc, layer.id);
      rows.push({
        layer,
        depth,
        nodeCount: nodes.length,
        selectedCount: nodes.filter((n) => selectedIds.includes(n.id)).length,
      });
      walk(layer.id, depth + 1);
    }
  };
  walk(undefined, 0);
  return rows;
}
