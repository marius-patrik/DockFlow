import type { VectorDocument } from './model';
import { moveArtboard } from './move-artboard';
import { cloneDoc } from './structure-clone-doc';

/** Rearrange All: grid by row/column with spacing; artwork follows. */
export function rearrangeArtboards(
  doc: VectorDocument,
  options: {
    layout?: 'row' | 'column' | undefined;
    columns?: number | undefined;
    spacing?: number | undefined;
    moveArtwork?: boolean | undefined;
  } = {},
): VectorDocument {
  const spacing = options.spacing ?? 40;
  const columns =
    options.layout === 'column'
      ? Math.max(1, Math.ceil(doc.artboards.length / (options.columns ?? 1)))
      : Math.max(1, options.columns ?? Math.ceil(Math.sqrt(doc.artboards.length)));
  const cellW = Math.max(...doc.artboards.map((b) => b.width)) + spacing;
  const cellH = Math.max(...doc.artboards.map((b) => b.height)) + spacing;
  let next = cloneDoc(doc);
  const origin = { x: doc.artboards[0]?.x ?? 0, y: doc.artboards[0]?.y ?? 0 };
  doc.artboards.forEach((board, index) => {
    const target = {
      x: origin.x + (index % columns) * cellW,
      y: origin.y + Math.floor(index / columns) * cellH,
    };
    next = moveArtboard(
      next,
      board.id,
      target.x - board.x,
      target.y - board.y,
      options.moveArtwork ?? true,
    );
  });
  return next;
}
