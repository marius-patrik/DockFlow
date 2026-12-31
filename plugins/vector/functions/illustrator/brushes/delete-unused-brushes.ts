import type { VectorDocument } from '../model';
import { unusedBrushIds } from '../unused-brush-ids';

export function deleteUnusedBrushes(doc: VectorDocument): VectorDocument {
  const unused = new Set(unusedBrushIds(doc));
  return { ...doc, brushes: doc.brushes.filter((b) => !unused.has(b.id)) };
}
