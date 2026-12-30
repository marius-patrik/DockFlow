import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { clampZoom } from './clamp-zoom';

export function fitZoomPercent(
  deck: SlideDeck,
  viewportWidthPx: number,
  viewportHeightPx: number,
  pxPerInch = 96,
): number {
  if (viewportWidthPx <= 0 || viewportHeightPx <= 0) return 100;
  const scale = Math.min(
    viewportWidthPx / (deck.widthIn * pxPerInch),
    viewportHeightPx / (deck.heightIn * pxPerInch),
  );
  return clampZoom(scale * 100);
}
