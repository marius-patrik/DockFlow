import type { VectorDocument } from './model';

export function deletePerspectivePreset(doc: VectorDocument, presetId: string): VectorDocument {
  return {
    ...doc,
    perspectivePresets: (doc.perspectivePresets ?? []).filter((p) => p.id !== presetId),
  };
}
