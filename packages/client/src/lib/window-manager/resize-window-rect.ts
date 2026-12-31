import { clampWindowRect } from './clamp-window-rect';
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
