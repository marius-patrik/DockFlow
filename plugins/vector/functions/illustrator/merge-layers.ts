import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

/** Merge selected layers into the topmost selected; flatten = merge all. */
export function mergeLayers(doc: VectorDocument, ids: string[]): VectorDocument {
  const selected = doc.layers.filter((l) => ids.includes(l.id));
  if (selected.length < 2) return doc;
  const target = selected[0];
  if (!target) return doc;
  const next = cloneDoc(doc);
  const doomed = new Set(selected.slice(1).map((l) => l.id));
  next.nodes = next.nodes.map((n) =>
    doomed.has(n.layerId ?? '') ? { ...n, layerId: target.id } : n,
  );
  next.layers = next.layers.filter((l) => !doomed.has(l.id));
  next.activeLayerId = target.id;
  return next;
}
