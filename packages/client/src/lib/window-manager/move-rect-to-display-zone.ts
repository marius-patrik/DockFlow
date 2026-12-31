import type { WindowRect } from './window-types';

/**
 * Move a window rect from one zone to another, preserving its
 * relative position and size as fractions of the zone, clamped so it
 * stays fully inside the target zone. A window filling its zone
 * fills the next one (the multi-monitor move semantic).
 */
export function moveRectToDisplayZone(
  rect: WindowRect,
  fromZone: WindowRect,
  toZone: WindowRect,
): WindowRect {
  const relX = fromZone.width > 0 ? (rect.x - fromZone.x) / fromZone.width : 0;
  const relY = fromZone.height > 0 ? (rect.y - fromZone.y) / fromZone.height : 0;
  const relW = fromZone.width > 0 ? rect.width / fromZone.width : 1;
  const relH = fromZone.height > 0 ? rect.height / fromZone.height : 1;
  const width = Math.min(toZone.width, Math.max(1, Math.round(relW * toZone.width)));
  const height = Math.min(toZone.height, Math.max(1, Math.round(relH * toZone.height)));
  return {
    width,
    height,
    x: Math.min(
      Math.max(toZone.x, Math.round(toZone.x + relX * toZone.width)),
      toZone.x + toZone.width - width,
    ),
    y: Math.min(
      Math.max(toZone.y, Math.round(toZone.y + relY * toZone.height)),
      toZone.y + toZone.height - height,
    ),
  };
}
