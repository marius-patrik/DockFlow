import { DISPLAY_ZONE_LAYOUTS, type DisplayZoneLayoutId } from './display-zones';

export function isDisplayZoneLayoutId(value: unknown): value is DisplayZoneLayoutId {
  return DISPLAY_ZONE_LAYOUTS.some((layout) => layout.id === value);
}
