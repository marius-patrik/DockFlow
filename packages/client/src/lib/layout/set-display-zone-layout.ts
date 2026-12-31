import type { DisplayZoneLayoutId } from '@/lib/window-manager/display-zones';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function setDisplayZoneLayout(layout: DisplayZoneLayoutId): void {
  setWindowsMeta({ ...windowsMeta, displayZones: layout });
  saveLayout();
}
