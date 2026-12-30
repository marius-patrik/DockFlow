import type { VectorDocument } from './model';

export const renameSavedSelection = (
  doc: VectorDocument,
  id: string,
  name: string,
): VectorDocument => ({
  ...doc,
  savedSelections: doc.savedSelections.map((s) =>
    s.id === id ? { ...s, name: name.trim() || s.name } : s,
  ),
});
