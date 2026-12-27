import { clampWindowRect } from './snap-rect';
import type { Direction, WindowRect } from './window-types';

/**
 * Keyboard geometry for floating windows (slice 2): resize grows
 * toward right/down and shrinks toward left/up (same sign convention
 * as tiled split resize), anchored at the top-left; move shifts the
 * whole window. Both clamp fully inside the area with a minimum
 * size, so a window can never be keyboard-driven off-screen.
 */
export function resizeWindowRect(
  rect: WindowRect,
  direction: Direction,
  step: number,
  area: WindowRect,
): WindowRect {
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  const horizontal = direction === 'left' || direction === 'right';
  return clampWindowRect(
    {
      ...rect,
      width: horizontal ? rect.width + sign * step : rect.width,
      height: horizontal ? rect.height : rect.height + sign * step,
    },
    area,
  );
}

export function moveWindowRect(
  rect: WindowRect,
  direction: Direction,
  step: number,
  area: WindowRect,
): WindowRect {
  const dx = direction === 'right' ? step : direction === 'left' ? -step : 0;
  const dy = direction === 'down' ? step : direction === 'up' ? -step : 0;
  return clampWindowRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, area);
}

/** Window whose rect contains the point (topmost = last), or -1. */
export function windowIndexAtPoint(rects: Array<WindowRect | null>, x: number, y: number): number {
  for (let index = rects.length - 1; index >= 0; index--) {
    const rect = rects[index];
    if (
      rect &&
      x >= rect.x &&
      x <= rect.x + rect.width &&
      y >= rect.y &&
      y <= rect.y + rect.height
    ) {
      return index;
    }
  }
  return -1;
}
