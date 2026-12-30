import { clampScale } from './clamp-scale';
import type { ViewState } from './view-system';

/** Zoom tool marquee: fit the dragged screen rect into the viewport. */
export function zoomMarquee(
  view: ViewState,
  rect: { x: number; y: number; width: number; height: number },
  viewport: { width: number; height: number },
): ViewState {
  const scale0 = clampScale(view.scale);
  const docRect = {
    x: (rect.x - view.offsetX) / scale0,
    y: (rect.y - view.offsetY) / scale0,
    width: Math.max(1, Math.abs(rect.width)) / scale0,
    height: Math.max(1, Math.abs(rect.height)) / scale0,
  };
  const scale = clampScale(
    Math.min(viewport.width / docRect.width, viewport.height / docRect.height),
  );
  return {
    scale,
    offsetX: (viewport.width - docRect.width * scale) / 2 - docRect.x * scale,
    offsetY: (viewport.height - docRect.height * scale) / 2 - docRect.y * scale,
  };
}
