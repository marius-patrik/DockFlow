import { registerShellHost } from '@dockflow/lib/shell-host/register-shell-host';
import { isTerminalPanelId } from '@dockflow/lib/terminal-sessions/is-terminal-panel-id';
import type { PanelId } from '@/lib/layout/panel-registry';
import { panelTitle } from '@/lib/layout/panel-title';
import { addPanel } from './add-panel';
import { applyWindowRuleForPanel } from './apply-window-rule-for-panel';
import { openTargetGroup } from './open-target-group';
import { animatePanelEnterFromOrigin } from './panels-animate-panel-enter-from-origin';
import { withinGroup } from './panels-within-group';
import { revealPanel } from './reveal-panel';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Generic open: existing panels are revealed where they live; new
 * panels go to the last active area (see open-target doc above). */
export function openPanel(id: PanelId) {
  if (!api) return;
  const existing = api.getPanel(id);
  if (existing) {
    if (!isTerminalPanelId(id)) existing.api.setTitle(panelTitle(id));
    revealPanel(existing);
    syncStore();
    animatePanelEnterFromOrigin(id);
    return;
  }
  const target = openTargetGroup();
  if (target) {
    addPanel(id, withinGroup(target));
    api.getPanel(id)?.api.setActive();
  } else {
    addPanel(id);
  }
  applyWindowRuleForPanel(id);
  syncStore();
}

// Lib/plugin surfaces open panels through the shell host, never by
// importing the layout subsystem (import-boundaries gate).
registerShellHost({ openPanel: (id) => openPanel(id as PanelId) });
