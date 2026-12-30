import type { Artboard, VectorDocument } from '../model';
import { canvasBounds } from './canvas-bounds';
import { parsePrintRange } from './parse-print-range';
import { placementOrigin } from './placement-origin';
import type { PrintPage, PrintSettings } from './prepress-types';
import { resolvePrintSettings } from './resolve-print-settings';

/** Print page plan: range, reverse order, fit/custom scale, tiling with
 * overlap (§21). The PDF exporter renders exactly this plan, so print
 * output and PDF export are identical by construction. */
export function planPrintPages(doc: VectorDocument, input: PrintSettings): PrintPage[] {
  const settings = resolvePrintSettings(input);
  const mediaWidth =
    settings.orientation === 'landscape'
      ? Math.max(settings.mediaWidth, settings.mediaHeight)
      : Math.min(settings.mediaWidth, settings.mediaHeight);
  const mediaHeight =
    settings.orientation === 'landscape'
      ? Math.min(settings.mediaWidth, settings.mediaHeight)
      : Math.max(settings.mediaWidth, settings.mediaHeight);
  const boards: (Artboard & { index: number })[] = settings.ignoreArtboards
    ? [
        {
          id: 'canvas',
          name: 'Whole canvas',
          index: 0,
          ...canvasBounds(doc),
        },
      ]
    : parsePrintRange(settings.range, doc.artboards.length).flatMap((index) => {
        const board = doc.artboards[index];
        return board ? [{ ...board, index }] : [];
      });
  const pages: PrintPage[] = [];
  for (const board of boards) {
    if (settings.scaleMode === 'tile') {
      // Full-page tiling uses the whole media; imageable tiling keeps each
      // tile inside the printer imageable area (media minus margin).
      const margin = settings.tileMode === 'imageable' ? settings.imageableMargin : 0;
      const tileWidth = Math.max(10, mediaWidth - margin * 2);
      const tileHeight = Math.max(10, mediaHeight - margin * 2);
      const stepX = Math.max(10, tileWidth - settings.tileOverlap);
      const stepY = Math.max(10, tileHeight - settings.tileOverlap);
      const columns = Math.max(1, Math.ceil((board.width - settings.tileOverlap) / stepX));
      const rows = Math.max(1, Math.ceil((board.height - settings.tileOverlap) / stepY));
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          pages.push({
            artboardIndex: board.index,
            artboardName: board.name,
            source: {
              x: board.x + column * stepX,
              y: board.y + row * stepY,
              width: Math.min(tileWidth, board.width - column * stepX),
              height: Math.min(tileHeight, board.height - row * stepY),
            },
            mediaWidth,
            mediaHeight,
            scale: 1,
            placement: { x: margin, y: margin },
            tile: { column, row, columns, rows },
          });
        }
      }
    } else {
      const scale =
        settings.scaleMode === 'fit'
          ? Math.min(mediaWidth / board.width, mediaHeight / board.height)
          : settings.scalePercent / 100;
      pages.push({
        artboardIndex: board.index,
        artboardName: board.name,
        source: { x: board.x, y: board.y, width: board.width, height: board.height },
        mediaWidth,
        mediaHeight,
        scale,
        placement: placementOrigin(
          { width: mediaWidth, height: mediaHeight },
          { width: board.width * scale, height: board.height * scale },
          settings.placement,
          settings.placementOffsetX,
          settings.placementOffsetY,
        ),
      });
    }
  }
  return settings.reverseOrder ? pages.reverse() : pages;
}
