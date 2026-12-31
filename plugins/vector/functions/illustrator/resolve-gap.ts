import { LIVE_PAINT_GAPS } from './live-paint';
import type { LivePaintGapSize } from './model';

export function resolveGap(gapSize: LivePaintGapSize, customGap = 0): number {
  return gapSize === 'custom' ? Math.min(500, Math.max(0, customGap)) : LIVE_PAINT_GAPS[gapSize];
}
