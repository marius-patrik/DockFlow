import { scratchpadTogglePlan } from '@/lib/window-manager/scratchpad-toggle-plan';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { showScratchpadPanel } from './show-scratchpad-panel';
import { hideScratchpadPanel } from './workspaces-hide-scratchpad-panel';

/**
 * Toggle the scratchpad: hide shown entries, else show the
 * longest-waiting hidden one (repeated toggles cycle through all).
 */
export function toggleScratchpad(): boolean {
  const plan = scratchpadTogglePlan(windowsMeta.scratchpad);
  if (!plan.show && plan.hide.length === 0) return false;
  setWindowsMeta({ ...windowsMeta, scratchpad: plan.entries });
  if (plan.show) return showScratchpadPanel(plan.show);
  for (const id of plan.hide) hideScratchpadPanel(id);
  return true;
}
