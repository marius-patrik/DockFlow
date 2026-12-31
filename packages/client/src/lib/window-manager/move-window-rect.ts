import { clampWindowRect } from './clamp-window-rect';
import type { Direction, WindowRect } from './window-types';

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
