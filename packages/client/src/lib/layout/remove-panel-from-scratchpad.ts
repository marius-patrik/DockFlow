import { removeFromScratchpad } from '@/lib/window-manager/remove-from-scratchpad';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';

/** Remove a panel from the scratchpad, back to a normal window. */
export function removePanelFromScratchpad(id: string): boolean {
  if (!windowsMeta.scratchpad.some((entry) => entry.panelId === id)) return false;
  setWindowsMeta({ ...windowsMeta, scratchpad: removeFromScratchpad(windowsMeta.scratchpad, id) });
  syncStore();
  saveLayout();
  return true;
}
