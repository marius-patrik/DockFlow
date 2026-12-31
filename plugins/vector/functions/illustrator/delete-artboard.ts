import type { VectorDocument } from './model';
import { nodesOnArtboard } from './nodes-on-artboard';
import { cloneDoc } from './structure-clone-doc';

export function deleteArtboard(
  doc: VectorDocument,
  id: string,
  options: { deleteArtwork?: boolean } = {},
): VectorDocument {
  if (doc.artboards.length <= 1) return doc;
  const board = doc.artboards.find((b) => b.id === id);
  if (!board) return doc;
  const next = cloneDoc(doc);
  if (options.deleteArtwork) {
    const doomed = new Set(nodesOnArtboard(doc, board).map((n) => n.id));
    next.nodes = next.nodes.filter((n) => !doomed.has(n.id));
  }
  next.artboards = next.artboards.filter((b) => b.id !== id);
  if (next.activeArtboardId === id)
    next.activeArtboardId = next.artboards[0]?.id ?? next.activeArtboardId;
  return next;
}
