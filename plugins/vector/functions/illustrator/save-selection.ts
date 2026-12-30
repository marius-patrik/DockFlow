import { newId, type SavedSelection, type VectorDocument } from './model';

export function saveSelection(
  doc: VectorDocument,
  name: string,
  nodeIds: string[],
): VectorDocument {
  const trimmed = name.trim() || 'Selection';
  const existing = doc.savedSelections.find((s) => s.name === trimmed);
  const entry: SavedSelection = {
    id: existing?.id ?? newId('selection'),
    name: trimmed,
    nodeIds: [...new Set(nodeIds)],
  };
  return {
    ...doc,
    savedSelections: existing
      ? doc.savedSelections.map((s) => (s.id === existing.id ? entry : s))
      : [...doc.savedSelections, entry],
  };
}
