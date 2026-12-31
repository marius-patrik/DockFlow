import type { Rect } from './artboard-view';

/** View transform fitting a rect (one board / all boards) in a viewport. */
export function zoomToFit(
  rect: Rect,
  viewport: { width: number; height: number },
  padding = 40,
): { scale: number; offsetX: number; offsetY: number } {
  const scale = Math.min(
    64,
    Math.max(
      0.01,
      Math.min(
        (viewport.width - padding * 2) / Math.max(1, rect.width),
        (viewport.height - padding * 2) / Math.max(1, rect.height),
      ),
    ),
  );
  return {
    scale,
    offsetX: (viewport.width - rect.width * scale) / 2 - rect.x * scale,
    offsetY: (viewport.height - rect.height * scale) / 2 - rect.y * scale,
  };
}
