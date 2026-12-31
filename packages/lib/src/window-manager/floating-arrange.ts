import { clampWindowRect } from './snap-rect';
import type { WindowRect } from './window-types';

/**
 * Floating-window arrangement (slice 4): cascade, centre and cycle
 * geometry as pure functions. Floating windows are peers of tiled
 * ones, so arranging them never touches the grid.
 */

export const CASCADE_STEP = 32;
export const CASCADE_MARGIN = 24;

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

/** Same size, centred in the area (clamped on-screen). */
export function centreRect(rect: WindowRect, area: WindowRect): WindowRect {
  return clampWindowRect(
    {
      ...rect,
      x: area.x + Math.round((area.width - rect.width) / 2),
      y: area.y + Math.round((area.height - rect.height) / 2),
    },
    area,
  );
}

/** Next index when cycling floating windows, with wrap-around. */
export function cycleIndex(count: number, current: number, delta: -1 | 1): number {
  if (count <= 0) return -1;
  if (current < 0 || current >= count) return delta === 1 ? 0 : count - 1;
  return (current + delta + count) % count;
}
