import type { VectorDocument } from '../model';

export function addSwatchesToGroup(
  doc: VectorDocument,
  groupId: string,
  swatchIds: string[],
): VectorDocument {
  const ids = new Set(doc.swatches.map((s) => s.id));
  return {
    ...doc,
    colorGroups: (doc.colorGroups ?? []).map((g) =>
      g.id === groupId
        ? {
            ...g,
            swatchIds: [...new Set([...g.swatchIds, ...swatchIds.filter((id) => ids.has(id))])],
          }
        : g,
    ),
  };
}
