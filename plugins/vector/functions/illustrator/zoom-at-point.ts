import { clampScale } from './clamp-scale';
import type { Vec } from './model';
import type { ViewState } from './view-system';
import { clamp } from './view-system-clamp';

/** Zoom keeping the document point under `screenPoint` stationary. */
export function zoomAtPoint(view: ViewState, screenPoint: Vec, factor: number): ViewState {
  const scale = clampScale(view.scale * clamp(factor, 0.05, 20));
  const ratio = scale / clampScale(view.scale);
  return {
    scale,
    offsetX: screenPoint.x - (screenPoint.x - view.offsetX) * ratio,
    offsetY: screenPoint.y - (screenPoint.y - view.offsetY) * ratio,
  };
}
