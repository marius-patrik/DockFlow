import type { VectorDocument } from './model';

export const deleteSavedSelection = (doc: VectorDocument, id: string): VectorDocument => ({
  ...doc,
  savedSelections: doc.savedSelections.filter((s) => s.id !== id),
});
