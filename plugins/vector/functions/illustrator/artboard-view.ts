import type { Artboard, VectorDocument } from './model';

/**
 * Artboard view geometry (parity §2/§18): the shared Rect type plus
 * fit-to-view transform, whole-canvas bounds, virtualised-rendering
 * visibility and trim/bleed/slug/safe-area guides. Split out of
 * structure.ts, which re-exports these so its public surface is
 * unchanged.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** View transform fitting a rect (one board / all boards) in a viewport. */
export function zoomToFit(
  rect: Rect,
  viewport: { width: number; height: number },
  padding = 40,
): { scale: number; offsetX: number; offsetY: number } {
  const scale = Math.min(
    64,
    Math.max(
      0.01,
      Math.min(
        (viewport.width - padding * 2) / Math.max(1, rect.width),
        (viewport.height - padding * 2) / Math.max(1, rect.height),
      ),
    ),
  );
  return {
    scale,
    offsetX: (viewport.width - rect.width * scale) / 2 - rect.x * scale,
    offsetY: (viewport.height - rect.height * scale) / 2 - rect.y * scale,
  };
}
export const allArtboardsBounds = (doc: VectorDocument): Rect => ({
  x: Math.min(...doc.artboards.map((b) => b.x)),
  y: Math.min(...doc.artboards.map((b) => b.y)),
  width:
    Math.max(...doc.artboards.map((b) => b.x + b.width)) -
    Math.min(...doc.artboards.map((b) => b.x)),
  height:
    Math.max(...doc.artboards.map((b) => b.y + b.height)) -
    Math.min(...doc.artboards.map((b) => b.y)),
});
/** Boards intersecting the visible canvas rect (virtualised rendering). */
export const visibleArtboards = (doc: VectorDocument, view: Rect): Artboard[] =>
  doc.artboards.filter(
    (b) =>
      b.x < view.x + view.width &&
      b.x + b.width > view.x &&
      b.y < view.y + view.height &&
      b.y + b.height > view.y,
  );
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
