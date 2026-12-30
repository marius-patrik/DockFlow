import type { VectorDocument } from '../model';
import { mapNodePaints } from './map-node-paints';
import { mapPaintSwatchIds } from './map-paint-swatch-ids';

/** Merge swatches into a keeper: artwork links repoint, merged removed. */
export function mergeSwatches(
  doc: VectorDocument,
  keepId: string,
  mergeIds: string[],
): VectorDocument {
  const keeper = doc.swatches.find((s) => s.id === keepId);
  if (!keeper) return doc;
  const merged = mergeIds.filter((id) => id !== keepId && doc.swatches.some((s) => s.id === id));
  if (merged.length === 0) return doc;
  const repoint = new Map(merged.map((id) => [id, keepId]));
  return {
    ...doc,
    nodes: mapNodePaints(doc.nodes, (paint) => mapPaintSwatchIds(paint, repoint)),
    symbols: doc.symbols.map((symbol) => ({
      ...symbol,
      nodes: mapNodePaints(symbol.nodes, (paint) => mapPaintSwatchIds(paint, repoint)),
    })),
    swatches: doc.swatches
      .filter((s) => !merged.includes(s.id))
      .map((s) => (s.tintOf && repoint.has(s.tintOf) ? { ...s, tintOf: keepId } : s)),
    colorGroups: (doc.colorGroups ?? []).map((g) => ({
      ...g,
      swatchIds: [...new Set(g.swatchIds.map((id) => repoint.get(id) ?? id))],
    })),
  };
}
