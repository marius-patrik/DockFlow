import type { Rect } from './artboard-view';
import type { Artboard, VectorDocument } from './model';

/** Trim/bleed/slug/video-safe rects + centre/cross-hair lines for a board. */
export function artboardGuides(doc: VectorDocument, board: Artboard) {
  const bleed =
    board.bleed ?? Math.max(doc.bleed.top, doc.bleed.right, doc.bleed.bottom, doc.bleed.left);
  const slug = board.slug ?? 0;
  const inset = (amount: number): Rect => ({
    x: board.x - amount,
    y: board.y - amount,
    width: board.width + amount * 2,
    height: board.height + amount * 2,
  });
  const safe = (fraction: number): Rect => ({
    x: board.x + (board.width * (1 - fraction)) / 2,
    y: board.y + (board.height * (1 - fraction)) / 2,
    width: board.width * fraction,
    height: board.height * fraction,
  });
  return {
    trim: { x: board.x, y: board.y, width: board.width, height: board.height },
    bleed: inset(bleed),
    slug: inset(bleed + slug),
    actionSafe: safe(0.93),
    titleSafe: safe(0.9),
    center: { x: board.x + board.width / 2, y: board.y + board.height / 2 },
  };
}
