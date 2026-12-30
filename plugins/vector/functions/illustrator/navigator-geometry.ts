import { clampScale } from './clamp-scale';
import type { NavigatorGeometry, ViewState } from './view-system';

/** Navigator thumbnail geometry for the document bounds + current view. */
export function navigatorGeometry(
  docBounds: { x: number; y: number; width: number; height: number },
  view: ViewState,
  viewport: { width: number; height: number },
  thumb: { width: number; height: number },
): NavigatorGeometry {
  const scale = Math.min(
    thumb.width / Math.max(1, docBounds.width),
    thumb.height / Math.max(1, docBounds.height),
  );
  const viewScale = clampScale(view.scale);
  const visible = {
    x: -view.offsetX / viewScale,
    y: -view.offsetY / viewScale,
    width: viewport.width / viewScale,
    height: viewport.height / viewScale,
  };
  return {
    scale,
    viewRect: {
      x: (visible.x - docBounds.x) * scale,
      y: (visible.y - docBounds.y) * scale,
      width: visible.width * scale,
      height: visible.height * scale,
    },
  };
}
