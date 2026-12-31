import { type Artboard, nodeBounds, type VectorDocument, type VectorNode } from './model';

/** Top-level nodes whose centre lies on the board (its artwork). */
export function nodesOnArtboard(doc: VectorDocument, board: Artboard): VectorNode[] {
  return doc.nodes.filter((node) => {
    const b = nodeBounds(node);
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    return (
      cx >= board.x && cx <= board.x + board.width && cy >= board.y && cy <= board.y + board.height
    );
  });
}
