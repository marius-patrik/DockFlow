import { clampScale } from './clamp-scale';
import type { Vec } from './model';
import type { NavigatorGeometry, ViewState } from './view-system';

/** Click/drag in the navigator: centre the view on that document point. */
export function navigatorCentre(
  docBounds: { x: number; y: number; width: number; height: number },
  thumbPoint: Vec,
  geometry: NavigatorGeometry,
  view: ViewState,
  viewport: { width: number; height: number },
): ViewState {
  const docPoint = {
    x: docBounds.x + thumbPoint.x / Math.max(1e-6, geometry.scale),
    y: docBounds.y + thumbPoint.y / Math.max(1e-6, geometry.scale),
  };
  const scale = clampScale(view.scale);
  return {
    scale,
    offsetX: viewport.width / 2 - docPoint.x * scale,
    offsetY: viewport.height / 2 - docPoint.y * scale,
  };
}
