import type { VectorDocument } from './model';
import type { ClipboardPayload } from './selection';

export function copyNodes(doc: VectorDocument, ids: string[]): ClipboardPayload {
  const set = new Set(ids);
  const nodes = doc.nodes.filter((n) => set.has(n.id)).map((n) => structuredClone(n));
  const layerIds = new Set(nodes.map((n) => n.layerId).filter(Boolean));
  return { nodes, layers: doc.layers.filter((l) => layerIds.has(l.id)).map((l) => ({ ...l })) };
}
