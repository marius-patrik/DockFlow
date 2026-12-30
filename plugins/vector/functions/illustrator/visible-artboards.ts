import type { Rect } from './artboard-view';
import type { Artboard, VectorDocument } from './model';

/** Boards intersecting the visible canvas rect (virtualised rendering). */
export const visibleArtboards = (doc: VectorDocument, view: Rect): Artboard[] =>
  doc.artboards.filter(
    (b) =>
      b.x < view.x + view.width &&
      b.x + b.width > view.x &&
      b.y < view.y + view.height &&
      b.y + b.height > view.y,
  );
