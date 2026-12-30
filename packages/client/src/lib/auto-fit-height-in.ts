import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { estimateTextHeightIn } from './estimate-text-height-in';

/** Height the shape wants under AutoFit resize (inches). */
export function autoFitHeightIn(shape: SlideShape): number {
  return shape.autoFit === 'resize' ? Math.max(shape.h, estimateTextHeightIn(shape)) : shape.h;
}
