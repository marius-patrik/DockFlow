import type { SnapZone, WindowRect } from './window-types';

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
