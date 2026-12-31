import { isTerminalPanelId } from '@dockflow/lib/terminal-sessions/is-terminal-panel-id';
import { terminalSessionNumber } from '@dockflow/lib/terminal-sessions/terminal-session-number';
import { documentPathFromPanelId } from '@dockflow/plugin-document/functions/document';
import i18n from '@/i18n';
import type { PanelId } from '@/lib/layout/panel-ids';
import { BROWSER_PAGE_PREFIX, PANEL_REGISTRY, SEARCH_EDITOR_PREFIX } from './panel-registry';
import { pathFromPanelId } from './path-from-panel-id';

export function panelTitle(id: string): string {
  const filePath = pathFromPanelId(id);
  if (filePath) return filePath.split('/').pop() ?? filePath;
  const docPath = documentPathFromPanelId(id);
  if (docPath) return docPath.split('/').pop() ?? docPath;
  if (id.startsWith(BROWSER_PAGE_PREFIX)) return i18n.t('browser.title');
  if (id.startsWith(SEARCH_EDITOR_PREFIX)) return i18n.t('searchEditor.title');
  if (isTerminalPanelId(id)) {
    const number = terminalSessionNumber(id);
    return number !== null && number >= 2 ? `${i18n.t('terminal')} ${number}` : i18n.t('terminal');
  }
  if (id === 'editor') return i18n.t('document.title');
  const definition = PANEL_REGISTRY[id as PanelId];
  return definition ? i18n.t(definition.titleKey) : id;
}
