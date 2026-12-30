import { translateNode, type VectorDocument } from './model';

export const applyMoves = (
  doc: VectorDocument,
  moves: Map<string, { dx: number; dy: number }>,
): { document: VectorDocument; movedIds: string[] } => {
  const movedIds: string[] = [];
  const nodes = doc.nodes.map((node) => {
    const move = moves.get(node.id);
    if (!move) return node;
    const dx = Math.round(move.dx * 1e6) / 1e6;
    const dy = Math.round(move.dy * 1e6) / 1e6;
    if (node.locked || (dx === 0 && dy === 0)) return node;
    movedIds.push(node.id);
    return translateNode(node, dx, dy);
  });
  return { document: { ...doc, nodes }, movedIds };
};
