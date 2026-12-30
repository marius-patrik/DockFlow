import { cycleDisplayZoneLayout } from '@/lib/window-manager/cycle-display-zone-layout';
import type { DisplayZoneLayoutId } from '@/lib/window-manager/display-zones';
import { setDisplayZoneLayout } from './set-display-zone-layout';
import { windowsMeta } from './set-windows-meta';

export function cycleDisplayZones(): DisplayZoneLayoutId {
  const next = cycleDisplayZoneLayout(windowsMeta.displayZones);
  setDisplayZoneLayout(next);
  return next;
}
