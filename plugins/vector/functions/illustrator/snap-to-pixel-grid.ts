import { applyMoves } from './align-system-apply-moves';
import { entries } from './align-system-entries';
import type { VectorDocument } from './model';

/** Round positions so geometric bounds land on whole points (pixel grid). */
export function snapToPixelGrid(
  doc: VectorDocument,
  nodeIds: string[],
): { document: VectorDocument; movedIds: string[] } {
  const moves = new Map<string, { dx: number; dy: number }>();
  for (const { node, rect } of entries(doc, nodeIds, 'geometric')) {
    moves.set(node.id, { dx: Math.round(rect.x) - rect.x, dy: Math.round(rect.y) - rect.y });
  }
  return applyMoves(doc, moves);
}
