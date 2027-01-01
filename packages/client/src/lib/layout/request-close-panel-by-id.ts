import { documentPathFromPanelId } from '@dockflow/lib/document';
import i18n from '@/i18n';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { useAppStore } from '@/store/app-store';
import { getSettingsValues } from '../get-settings-values';
import { closePanelById } from './close-panel-by-id';
import { pathFromPanelId } from './path-from-panel-id';
import { api } from './set-api';

/**
 * Close a tab with the same guards as its close button: dirty-editor
 * confirm (`general.confirmCloseDirty`) and terminal-session confirm.
 * Every user-initiated close routes here — tab button, Cmd/Ctrl+W
 * (`window.close-panel`), palette, menus — so no path silently discards
 * unsaved work or kills a terminal session. Resolves true when closed.
 */
export async function requestClosePanelById(id: string, label?: string): Promise<boolean> {
  const panel = api?.getPanel(id);
  if (!panel) return false;
  const name = label ?? panel.api.title ?? id;
  // Editor/document/pdf tabs carry their file path in the panel id;
  // dirty state is keyed by that path (same derivation as the tab).
  const path = pathFromPanelId(id) ?? documentPathFromPanelId(id);
  const dirty = path ? Boolean(useAppStore.getState().dirtyFiles[path]) : false;
  if (
    dirty &&
    getSettingsValues()['general.confirmCloseDirty'] !== false &&
    !(await requestConfirm({
      title: i18n.t('confirmDialog.closeDirtyTitle', { label: name }),
      description: i18n.t('confirmDialog.closeDirtyBody', { label: name }),
      actionLabel: i18n.t('confirmDialog.closeAnyway'),
      destructive: true,
    }))
  ) {
    return false;
  }
  // Terminal sessions do not survive panel close: warn first (§20).
  if (
    (id === 'terminal' || id.startsWith('terminal:')) &&
    !(await requestConfirm({
      title: i18n.t('panelUx.terminalCloseTitle'),
      description: i18n.t('panelUx.terminalCloseBody'),
      actionLabel: i18n.t('panelUx.terminalCloseAction'),
      destructive: true,
    }))
  ) {
    return false;
  }
  closePanelById(id);
  return true;
}
