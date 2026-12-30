import type { VectorDocument } from '../model';
import { usedBrushIds } from './used-brush-ids';

export function deleteUnusedBrushes(doc: VectorDocument): VectorDocument {
  const used = usedBrushIds(doc);
  return { ...doc, brushes: doc.brushes.filter((b) => used.has(b.id)) };
}
