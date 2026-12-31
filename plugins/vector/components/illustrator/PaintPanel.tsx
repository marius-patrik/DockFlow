import type { LivePaintGapSize } from '../../functions/illustrator/model';

export const btn = 'rounded border px-1.5 py-1 text-xs hover:bg-accent disabled:opacity-50';

export interface PaintOptions {
  /** Current fill colour for Shape Builder / Live Paint faces. */
  fillColor: string;
  gapSize: LivePaintGapSize;
  gap: number;
  /** Shape Builder gap detection distance, points. */
  builderGap: number;
  mergeSameFill: boolean;
}
export { defaultPaintOptions } from './default-paint-options';
