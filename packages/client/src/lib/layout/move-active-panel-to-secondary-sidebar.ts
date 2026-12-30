import { PANEL_IDS, type PanelId } from '@/lib/layout/panel-registry';
import { openPanelInSecondarySidebar } from './open-panel-in-secondary-sidebar';
import { api } from './set-api';

/** Move the active panel into the secondary sidebar. Only plain
 * panel ids move; file/browser/document tabs stay where they are. */
export function moveActivePanelToSecondarySidebar(): boolean {
  const activeId = api?.activePanel?.id;
  if (!activeId || !(PANEL_IDS as readonly string[]).includes(activeId)) return false;
  openPanelInSecondarySidebar(activeId as PanelId);
  return true;
}
