import { useAppStore } from '@/store/app-store';
import { toggleArea } from './edge-actions-toggle-area';
import { sidebarArea } from './edge-areas';

/**
 * Show/hide the secondary sidebar to a target state
 * (workbench.secondarySideBarDefaultVisibility). No-op when already
 * there; respects the enabled setting via toggleArea.
 */
export function setSecondarySidebarVisible(visible: boolean) {
  if (useAppStore.getState().secondarySidebarOpen === visible) return;
  toggleArea(sidebarArea);
}
