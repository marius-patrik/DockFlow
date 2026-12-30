import { type Artboard, translateNode, type VectorDocument } from './model';
import { nodesOnArtboard } from './nodes-on-artboard';
import { cloneDoc } from './structure-clone-doc';

export function moveArtboard(
  doc: VectorDocument,
  id: string,
  dx: number,
  dy: number,
  moveArtwork: boolean,
): VectorDocument {
  const board = doc.artboards.find((b) => b.id === id);
  if (!board) return doc;
  const artwork = moveArtwork ? new Set(nodesOnArtboard(doc, board).map((n) => n.id)) : new Set();
  const next = cloneDoc(doc);
  const moved = next.artboards.find((b) => b.id === id) as Artboard;
  moved.x += dx;
  moved.y += dy;
  next.nodes = next.nodes.map((n) => (artwork.has(n.id) ? translateNode(n, dx, dy) : n));
  return next;
}
