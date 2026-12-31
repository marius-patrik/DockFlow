import { TERMINAL_SESSION_PREFIX } from '@dockflow/lib/terminal-sessions/is-terminal-panel-id';
import { documentPathFromPanelId } from '@dockflow/plugin-document/functions/document';
import type { PanelId } from '@/lib/layout/panel-ids';
import {
  BROWSER_PAGE_PREFIX,
  DYNAMIC_PANEL_SOURCES,
  EDITOR_FILE_PREFIX,
  PANEL_REGISTRY,
  type PanelSource,
  SEARCH_EDITOR_PREFIX,
} from './panel-registry';
import { panelTitle } from './panel-title';

/**
 * Resolve a panel instance id to its source. Dockview panel props carry
 * the instance id but not the component name it was created with, so
 * resolution follows the same id conventions as panelTitle and the
 * panel-creation paths: registry ids are exact, dynamic panels carry a
 * typed prefix (editor:<path>, search:<id>, browser:<id>,
 * document:<path>, pdf:<path>), and legacy editor/pdf ids are exact.
 */
export function panelSourceForId(
  id: string,
): { source: PanelSource; boundaryLabel: string } | null {
  const definition = PANEL_REGISTRY[id as PanelId];
  if (definition) return { source: definition, boundaryLabel: panelTitle(id) };
  if (id.startsWith(EDITOR_FILE_PREFIX))
    return { source: DYNAMIC_PANEL_SOURCES.editorFile, boundaryLabel: 'Panel' };
  if (id.startsWith(SEARCH_EDITOR_PREFIX))
    return { source: DYNAMIC_PANEL_SOURCES.searchEditor, boundaryLabel: 'Panel' };
  if (id.startsWith(BROWSER_PAGE_PREFIX))
    return { source: DYNAMIC_PANEL_SOURCES.browserPage, boundaryLabel: 'Panel' };
  if (documentPathFromPanelId(id))
    return { source: DYNAMIC_PANEL_SOURCES.documentFile, boundaryLabel: 'Panel' };
  if (id.startsWith(TERMINAL_SESSION_PREFIX))
    return { source: DYNAMIC_PANEL_SOURCES.terminalSession, boundaryLabel: panelTitle(id) };
  if (id === 'editor' || id === 'pdf')
    return { source: DYNAMIC_PANEL_SOURCES.legacyDocument, boundaryLabel: 'Panel' };
  return null;
}
