import type { WindowRect } from './window-types';

/** Clamp a floating rect fully inside `area`, enforcing a minimum size. */
export function clampWindowRect(
  rect: WindowRect,
  area: WindowRect,
  minWidth = 240,
  minHeight = 160,
): WindowRect {
  const width = Math.min(area.width, Math.max(minWidth, rect.width));
  const height = Math.min(area.height, Math.max(minHeight, rect.height));
  return {
    width,
    height,
    x: Math.min(Math.max(area.x, rect.x), area.x + area.width - width),
    y: Math.min(Math.max(area.y, rect.y), area.y + area.height - height),
  };
}
