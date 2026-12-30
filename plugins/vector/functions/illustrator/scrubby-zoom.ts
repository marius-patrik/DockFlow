import type { Vec } from './model';
import type { ViewState } from './view-system';
import { clamp } from './view-system-clamp';
import { zoomAtPoint } from './zoom-at-point';

/** Scrubby zoom: horizontal drag distance maps exponentially to scale. */
export function scrubbyZoom(view: ViewState, anchorScreen: Vec, dragDx: number): ViewState {
  return zoomAtPoint(view, anchorScreen, Math.exp(clamp(dragDx, -600, 600) / 240));
}
