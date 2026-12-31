import { documentPathFromPanelId } from '@dockflow/plugin-document/functions/document';
import {
  BROWSER_PAGE_PREFIX,
  SEARCH_EDITOR_PREFIX,
  TERMINAL_SESSION_PREFIX,
} from '@/lib/layout/panel-registry';
import { panelTitle } from '@/lib/layout/panel-title';
import { pathFromPanelId } from '@/lib/layout/path-from-panel-id';
import { api } from './set-api';

/** Re-apply localised titles to open panels (after a language switch). */
export function retitlePanels() {
  if (!api) return;
  for (const panel of api.panels) {
    if (
      !pathFromPanelId(panel.id) &&
      !documentPathFromPanelId(panel.id) &&
      !panel.id.startsWith(BROWSER_PAGE_PREFIX) &&
      !panel.id.startsWith(SEARCH_EDITOR_PREFIX) &&
      // Terminal titles carry the live cwd; the panel owns them.
      !panel.id.startsWith(TERMINAL_SESSION_PREFIX) &&
      panel.id !== 'terminal'
    )
      panel.api.setTitle(panelTitle(panel.id));
  }
}
