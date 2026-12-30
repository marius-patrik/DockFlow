import { movePanelToWorkspace } from './move-panel-to-workspace';
import { api } from './set-api';
import { windowsMeta } from './set-windows-meta';
import { snapPanelById } from './snap-panel-by-id';
import { toggleAlwaysOnTopById } from './toggle-always-on-top-by-id';
import { toggleFloatPanelById } from './toggle-float-panel-by-id';
import { windowRuleForPanel } from './window-rule-for-panel';

/** Apply the matching rule to a just-opened panel. Returns applied. */
export function applyWindowRuleForPanel(id: string): boolean {
  const panel = api?.getPanel(id);
  const rule = windowRuleForPanel(id);
  if (!api || !panel || !rule) return false;
  if (rule.workspaceId && rule.workspaceId !== windowsMeta.activeWorkspaceId) {
    return movePanelToWorkspace(id, rule.workspaceId);
  }
  if (rule.mode === 'floating') {
    if (rule.snapZone) snapPanelById(id, rule.snapZone);
    else if (panel.api.location.type !== 'floating') toggleFloatPanelById(id);
  } else if (panel.api.location.type === 'floating') {
    toggleFloatPanelById(id);
  }
  if (rule.alwaysOnTop && !windowsMeta.alwaysOnTop.includes(id)) {
    toggleAlwaysOnTopById(id);
  }
  return true;
}
