import { definePerspectiveGrid } from './define-perspective-grid';
import type { VectorDocument } from './model';

export function applyPerspectivePreset(doc: VectorDocument, presetId: string): VectorDocument {
  const preset = (doc.perspectivePresets ?? []).find((p) => p.id === presetId);
  if (!preset || doc.perspective.locked) return doc;
  return { ...doc, perspective: definePerspectiveGrid(doc.perspective, preset.grid) };
}
