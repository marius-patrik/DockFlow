import type { WindowRect } from './window-types';

/**
 * Display zones (slice 8): virtual monitors inside the viewport —
 * FancyZones-style regions a floating window can snap to and move
 * between, the stepping stone to real multi-monitor parity. Pure
 * geometry; the runtime in layout.ts owns placement + persistence.
 */

export type DisplayZoneLayoutId = 'single' | 'halves' | 'thirds' | 'quadrants' | 'main-side';

export const DISPLAY_ZONE_LAYOUTS: Array<{ id: DisplayZoneLayoutId; label: string }> = [
  { id: 'single', label: 'Single display' },
  { id: 'halves', label: 'Two halves' },
  { id: 'thirds', label: 'Three columns' },
  { id: 'quadrants', label: 'Quadrants' },
  { id: 'main-side', label: 'Main + side' },
];

export function isDisplayZoneLayoutId(value: unknown): value is DisplayZoneLayoutId {
  return DISPLAY_ZONE_LAYOUTS.some((layout) => layout.id === value);
}

export function cycleDisplayZoneLayout(
  current: DisplayZoneLayoutId,
  delta: -1 | 1 = 1,
): DisplayZoneLayoutId {
  const index = DISPLAY_ZONE_LAYOUTS.findIndex((layout) => layout.id === current);
  const next = (index + delta + DISPLAY_ZONE_LAYOUTS.length) % DISPLAY_ZONE_LAYOUTS.length;
  return DISPLAY_ZONE_LAYOUTS[next]?.id ?? 'single';
}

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

/** Index of the zone containing a point; nearest zone when outside all. */
export function displayZoneIndexAtPoint(zones: WindowRect[], x: number, y: number): number {
  const inside = zones.findIndex(
    (zone) => x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height,
  );
  if (inside >= 0) return inside;
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  zones.forEach((zone, index) => {
    const dx = Math.max(zone.x - x, 0, x - (zone.x + zone.width));
    const dy = Math.max(zone.y - y, 0, y - (zone.y + zone.height));
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/** Zone a window belongs to, by its centre. */
export function displayZoneIndexForRect(zones: WindowRect[], rect: WindowRect): number {
  return displayZoneIndexAtPoint(zones, rect.x + rect.width / 2, rect.y + rect.height / 2);
}

/** Next/previous zone index, wrapping; -1 when there is nowhere to go. */
export function adjacentDisplayZoneIndex(count: number, current: number, delta: -1 | 1): number {
  if (count <= 1) return -1;
  const from = current >= 0 && current < count ? current : 0;
  return (from + delta + count) % count;
}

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
