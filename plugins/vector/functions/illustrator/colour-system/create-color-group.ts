import { type ColorGroup, newId, type VectorDocument } from '../model';

// --- Colour groups -------------------------------------------------------------
export function createColorGroup(
  doc: VectorDocument,
  name: string,
  swatchIds: string[],
): { document: VectorDocument; group: ColorGroup } {
  const ids = new Set(doc.swatches.map((s) => s.id));
  const group: ColorGroup = {
    id: newId('color-group'),
    name: name.trim() || 'Colour group',
    swatchIds: swatchIds.filter((id) => ids.has(id)),
  };
  return { document: { ...doc, colorGroups: [...(doc.colorGroups ?? []), group] }, group };
}
