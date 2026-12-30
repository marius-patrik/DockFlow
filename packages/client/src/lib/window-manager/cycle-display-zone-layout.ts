import { DISPLAY_ZONE_LAYOUTS, type DisplayZoneLayoutId } from './display-zones';

export function cycleDisplayZoneLayout(
  current: DisplayZoneLayoutId,
  delta: -1 | 1 = 1,
): DisplayZoneLayoutId {
  const index = DISPLAY_ZONE_LAYOUTS.findIndex((layout) => layout.id === current);
  const next = (index + delta + DISPLAY_ZONE_LAYOUTS.length) % DISPLAY_ZONE_LAYOUTS.length;
  return DISPLAY_ZONE_LAYOUTS[next]?.id ?? 'single';
}
