import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function deleteLayer(
  doc: VectorDocument,
  id: string,
  options: { deleteArtwork?: boolean } = {},
): VectorDocument {
  if (doc.layers.length <= 1) return doc;
  const next = cloneDoc(doc);
  const doomed = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const layer of next.layers)
      if (layer.parentId && doomed.has(layer.parentId) && !doomed.has(layer.id)) {
        doomed.add(layer.id);
        grew = true;
      }
  }
  if (next.layers.every((l) => doomed.has(l.id))) return doc;
  next.layers = next.layers.filter((l) => !doomed.has(l.id));
  const fallback = next.layers[0]?.id ?? next.activeLayerId;
  next.nodes = options.deleteArtwork
    ? next.nodes.filter((n) => !doomed.has(n.layerId ?? ''))
    : next.nodes.map((n) => (doomed.has(n.layerId ?? '') ? { ...n, layerId: fallback } : n));
  if (doomed.has(next.activeLayerId)) next.activeLayerId = fallback;
  return next;
}
