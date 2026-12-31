import { estimateTextHeightIn } from '@dockflow/lib/estimate-text-height-in';
import type { SlideShape } from '@dockflow/lib/slide/slide-model';

/** Font scale factor for AutoFit shrink (1 when it already fits). */
export function autoFitScale(shape: SlideShape): number {
  if (shape.autoFit !== 'shrink') return 1;
  const needed = estimateTextHeightIn(shape);
  if (needed <= shape.h || needed <= 0) return 1;
  return Math.max(0.3, shape.h / needed);
}
