import type { DisplayZoneLayoutId } from './display-zones';
import type { WindowRect } from './window-types';

/** Zone rects as viewport fractions [x, y, width, height]. */
const ZONE_FRACTIONS: Record<DisplayZoneLayoutId, Array<[number, number, number, number]>> = {
  single: [[0, 0, 1, 1]],
  halves: [
    [0, 0, 0.5, 1],
    [0.5, 0, 0.5, 1],
  ],
  thirds: [
    [0, 0, 1 / 3, 1],
    [1 / 3, 0, 1 / 3, 1],
    [2 / 3, 0, 1 / 3, 1],
  ],
  quadrants: [
    [0, 0, 0.5, 0.5],
    [0.5, 0, 0.5, 0.5],
    [0, 0.5, 0.5, 0.5],
    [0.5, 0.5, 0.5, 0.5],
  ],
  'main-side': [
    [0, 0, 0.62, 1],
    [0.62, 0, 0.38, 1],
  ],
};

/**
 * Zone rects inside `area`. With a gap, multi-zone layouts inset each
 * zone by half the gap so neighbouring zones sit one gap apart;
 * single display is the whole area, gap-free (like snap full).
 */
export function displayZoneRects(
  layout: DisplayZoneLayoutId,
  area: WindowRect,
  gap = 0,
): WindowRect[] {
  const inset = layout === 'single' ? 0 : Math.floor(Math.max(0, gap) / 2);
  return ZONE_FRACTIONS[layout].map(([fx, fy, fw, fh]) => ({
    x: Math.round(area.x + fx * area.width) + inset,
    y: Math.round(area.y + fy * area.height) + inset,
    width: Math.max(1, Math.round(fw * area.width) - inset * 2),
    height: Math.max(1, Math.round(fh * area.height) - inset * 2),
  }));
}
