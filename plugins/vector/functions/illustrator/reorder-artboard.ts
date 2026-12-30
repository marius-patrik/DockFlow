import type { VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function reorderArtboard(doc: VectorDocument, id: string, toIndex: number): VectorDocument {
  const next = cloneDoc(doc);
  const from = next.artboards.findIndex((b) => b.id === id);
  if (from < 0) return doc;
  const [board] = next.artboards.splice(from, 1);
  if (!board) return doc;
  next.artboards.splice(Math.max(0, Math.min(next.artboards.length, toIndex)), 0, board);
  return next;
}
