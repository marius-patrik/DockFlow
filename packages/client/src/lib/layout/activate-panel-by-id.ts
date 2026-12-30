import { animatePanelEnterFromOrigin } from './panels-animate-panel-enter-from-origin';
import { revealPanel } from './reveal-panel';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Tab context-menu operations, all by panel id so right-clicking a
 * non-active tab acts on THAT tab, never the active one. */
export function activatePanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  revealPanel(panel);
  syncStore();
  animatePanelEnterFromOrigin(id);
}
