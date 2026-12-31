import { loadLocalSettings } from '@/lib/settings';
import type { EdgeAreaId } from './core';

/**
 * General customisation: an edge area can be disabled completely
 * (general.secondaryPanelEnabled / general.secondarySidebarEnabled,
 * default on; profiles may set them, e.g. macOS). Disabled areas never
 * open — toggle, keybinding, palette, menus and open-in-area all land
 * here — and an already-open area hides.
 */
export function isSecondaryAreaEnabled(areaId: EdgeAreaId): boolean {
  const key =
    areaId === 'panel' ? 'general.secondaryPanelEnabled' : 'general.secondarySidebarEnabled';
  return loadLocalSettings().values[key] !== false;
}
