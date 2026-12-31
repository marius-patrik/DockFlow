import { clampScale } from './clamp-scale';
import type { ViewState } from './view-system';
import { finite } from './view-system-finite';

/** Hand tool pan by a screen-space delta. */
export const panView = (view: ViewState, dx: number, dy: number): ViewState => ({
  scale: clampScale(view.scale),
  offsetX: view.offsetX + finite(dx, 0),
  offsetY: view.offsetY + finite(dy, 0),
});
