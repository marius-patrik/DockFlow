import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { clampZoom } from './clamp-zoom';

export function zoomToSelectionPercent(
  shape: Pick<SlideShape, 'w' | 'h'>,
  viewportWidthPx: number,
  viewportHeightPx: number,
  pxPerInch = 96,
): number {
  if (shape.w <= 0 || shape.h <= 0) return 100;
  const scale = Math.min(
    viewportWidthPx / (shape.w * pxPerInch),
    viewportHeightPx / (shape.h * pxPerInch),
  );
  return clampZoom(scale * 100);
}
