import type { SecondaryPanelLocation } from '@/store/app-store';
import { areaGroup } from './area-group';
import type { EdgeArea } from './edge-areas';
import { ensureAreaGroup } from './ensure-area-group';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Apply a new configured location live (setting change). Only moves
 * an existing group; a never-opened area is created at the new
 * location on first toggle (no empty group materialises). */
export function setAreaLocation(area: EdgeArea, location: SecondaryPanelLocation) {
  if (area.storeLocation() === location && areaGroup(area)) return;
  area.setStore({ location });
  if (!api) return;
  if (areaGroup(area)) ensureAreaGroup(area, location);
  syncStore();
  saveLayout();
}
