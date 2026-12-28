/** Snap a window rect to monitor edges within a distance (styling §B). Form follows function. */
import type { WindowRect } from './window-resize-direction';

export function snapWindowRect(
  rect: WindowRect,
  monitor: WindowRect,
  distance: number,
): WindowRect {
  if (distance <= 0) return rect;
  let { x, y } = rect;
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  const monitorRight = monitor.x + monitor.width;
  const monitorBottom = monitor.y + monitor.height;
  if (Math.abs(x - monitor.x) <= distance) x = monitor.x;
  else if (Math.abs(right - monitorRight) <= distance) x = monitorRight - rect.width;
  if (Math.abs(y - monitor.y) <= distance) y = monitor.y;
  else if (Math.abs(bottom - monitorBottom) <= distance) y = monitorBottom - rect.height;
  return { ...rect, x, y };
}
