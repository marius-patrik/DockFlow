import type { VectorDocument } from '../model';
import type { HyperlinkTarget } from './colour-table-types';
import { hyperlinkTargets } from './hyperlink-targets';

/** Hyperlink targets intersecting one artboard, clipped to it (PDF page). */
export function hyperlinkTargetsForBoard(
  doc: VectorDocument,
  board: { x: number; y: number; width: number; height: number },
): HyperlinkTarget[] {
  return hyperlinkTargets(doc)
    .map((target) => {
      const x = Math.max(target.x, board.x);
      const y = Math.max(target.y, board.y);
      const width = Math.min(target.x + target.width, board.x + board.width) - x;
      const height = Math.min(target.y + target.height, board.y + board.height) - y;
      return { ...target, x, y, width, height };
    })
    .filter((target) => target.width > 0 && target.height > 0);
}
