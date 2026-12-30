import { nextTerminalSessionId } from '@dockflow/lib/terminal-sessions/next-terminal-session-id';
import { EDITOR_FILE_TAB, TERMINAL_SESSION_COMPONENT } from '@/lib/layout/panel-registry';
import { panelTitle } from '@/lib/layout/panel-title';
import { withinGroup } from './panels-within-group';
import { api } from './set-api';
import { syncStore } from './sync-store';

/**
 * Open an additional terminal session as a real Dockview tab
 * (`terminal:<n>`, own PTY), in the group of `fromPanelId` (default:
 * the active panel) or split `direction` from it. `profile` travels in
 * Dockview params so the tab restores with its profile. The first
 * session stays the plain `terminal` panel (openPanel).
 */
export function openTerminalSession(options?: {
  direction?: 'right' | 'below' | undefined;
  fromPanelId?: string | undefined;
  profile?: string | undefined;
}): string | null {
  if (!api) return null;
  const from =
    (options?.fromPanelId ? api.getPanel(options.fromPanelId) : undefined) ?? api.activePanel;
  const id = nextTerminalSessionId(api.panels.map((panel) => panel.id));
  const position = from
    ? options?.direction
      ? { referencePanel: from, direction: options.direction }
      : withinGroup(from.group)
    : undefined;
  api.addPanel({
    id,
    component: TERMINAL_SESSION_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: panelTitle(id),
    params: { profile: options?.profile },
    ...(position ? { position } : {}),
  });
  api.getPanel(id)?.api.setActive();
  syncStore();
  return id;
}
