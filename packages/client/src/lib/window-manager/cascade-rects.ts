import { clampWindowRect } from './clamp-window-rect';
import { CASCADE_MARGIN, CASCADE_STEP } from './floating-arrange';
import type { WindowRect } from './window-types';

/**
 * Cascade rects: each window keeps its size (capped to the area),
 * offset diagonally from the top-left margin; the offset wraps so
 * every window stays fully on-screen however many there are.
 */
export function cascadeRects(rects: WindowRect[], area: WindowRect): WindowRect[] {
  return rects.map((rect, index) => {
    const width = Math.min(rect.width, Math.max(160, area.width - CASCADE_MARGIN * 2));
    const height = Math.min(rect.height, Math.max(120, area.height - CASCADE_MARGIN * 2));
    const spanX = Math.max(1, area.width - width - CASCADE_MARGIN * 2);
    const spanY = Math.max(1, area.height - height - CASCADE_MARGIN * 2);
    const steps = Math.max(
      1,
      Math.min(Math.floor(spanX / CASCADE_STEP), Math.floor(spanY / CASCADE_STEP)) + 1,
    );
    const offset = (index % steps) * CASCADE_STEP;
    return clampWindowRect(
      { x: area.x + CASCADE_MARGIN + offset, y: area.y + CASCADE_MARGIN + offset, width, height },
      area,
    );
  });
}
