import type { SnapZone, WindowRect } from './window-types';

/** Rect a floating window takes when snapped to `zone` of `area`. */
export function snapRect(zone: SnapZone, area: WindowRect, gap = 0): WindowRect {
  const halfW = Math.floor((area.width - gap) / 2);
  const halfH = Math.floor((area.height - gap) / 2);
  const rightX = area.x + area.width - halfW;
  const bottomY = area.y + area.height - halfH;
  switch (zone) {
    case 'full':
      return { ...area };
    case 'left-half':
      return { x: area.x, y: area.y, width: halfW, height: area.height };
    case 'right-half':
      return { x: rightX, y: area.y, width: halfW, height: area.height };
    case 'top-half':
      return { x: area.x, y: area.y, width: area.width, height: halfH };
    case 'bottom-half':
      return { x: area.x, y: bottomY, width: area.width, height: halfH };
    case 'top-left':
      return { x: area.x, y: area.y, width: halfW, height: halfH };
    case 'top-right':
      return { x: rightX, y: area.y, width: halfW, height: halfH };
    case 'bottom-left':
      return { x: area.x, y: bottomY, width: halfW, height: halfH };
    case 'bottom-right':
      return { x: rightX, y: bottomY, width: halfW, height: halfH };
  }
}

/**
 * Snap zone for a pointer at (x, y) within `area`, or null when not
 * near an edge. `threshold` px from an edge arms that edge; corners
 * combine. Used for drag-to-edge preview + release-to-snap.
 */
export function snapZoneAtPoint(
  x: number,
  y: number,
  area: WindowRect,
  threshold = 24,
): SnapZone | null {
  const nearLeft = x <= area.x + threshold;
  const nearRight = x >= area.x + area.width - threshold;
  const nearTop = y <= area.y + threshold;
  const nearBottom = y >= area.y + area.height - threshold;
  if (nearTop && nearLeft) return 'top-left';
  if (nearTop && nearRight) return 'top-right';
  if (nearBottom && nearLeft) return 'bottom-left';
  if (nearBottom && nearRight) return 'bottom-right';
  if (nearLeft) return 'left-half';
  if (nearRight) return 'right-half';
  if (nearTop) return 'full';
  if (nearBottom) return 'bottom-half';
  return null;
}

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
