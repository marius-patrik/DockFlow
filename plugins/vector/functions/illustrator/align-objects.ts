import type { AlignMode, AlignOptions, Rect } from './align-system';
import { applyMoves } from './align-system-apply-moves';
import { entries } from './align-system-entries';
import { referenceRect } from './align-system-reference-rect';
import { snapDelta } from './align-system-snap-delta';
import type { VectorDocument } from './model';

export function alignObjects(
  doc: VectorDocument,
  nodeIds: string[],
  mode: AlignMode,
  options: AlignOptions = {},
): { document: VectorDocument; movedIds: string[]; reference: Rect | null } {
  const list = entries(doc, nodeIds, options.bounds ?? 'geometric');
  const reference = referenceRect(doc, list, options);
  if (!reference || list.length === 0) return { document: doc, movedIds: [], reference };
  const moves = new Map<string, { dx: number; dy: number }>();
  for (const { node, rect } of list) {
    if (options.target === 'key-object' && node.id === options.keyNodeId) continue;
    const dx =
      mode === 'left'
        ? reference.x - rect.x
        : mode === 'right'
          ? reference.x + reference.width - (rect.x + rect.width)
          : mode === 'centre-x'
            ? reference.x + reference.width / 2 - (rect.x + rect.width / 2)
            : 0;
    const dy =
      mode === 'top'
        ? reference.y - rect.y
        : mode === 'bottom'
          ? reference.y + reference.height - (rect.y + rect.height)
          : mode === 'centre-y'
            ? reference.y + reference.height / 2 - (rect.y + rect.height / 2)
            : 0;
    moves.set(node.id, snapDelta(rect, dx, dy, options.pixelGrid));
  }
  return { ...applyMoves(doc, moves), reference };
}
