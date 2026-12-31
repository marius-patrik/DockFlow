import { layerNodes } from './layer-nodes';
import { layerTree } from './layer-tree';
import type { VectorDocument } from './model';

export function searchLayers(doc: VectorDocument, query: string, kind?: string) {
  const needle = query.trim().toLowerCase();
  return layerTree(doc).filter(
    (row) =>
      (!needle || row.layer.name.toLowerCase().includes(needle)) &&
      (!kind || layerNodes(doc, row.layer.id).some((n) => n.kind === kind)),
  );
}
