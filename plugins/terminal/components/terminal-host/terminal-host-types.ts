import type { PanelId } from '@dockflow/lib/panel-ids';

/** Signed-in user the Terminal panel gate + storage scoping need. */
export interface TerminalSession {
  user: { id: string };
}

/** Background-task notification the shell raises when a command
 * finishes while the terminal tab is not active. */
export interface TerminalBackgroundTask {
  panelId: PanelId;
  outcome: 'complete' | 'failed' | 'permission';
  title: string;
  description?: string | undefined;
  openLabel: string;
  durationMs?: number | undefined;
}

/**
 * Host registry contract (sheet pattern): session, shell actions and
 * translation reach the Terminal panel through this registry, which
 * the client registers before the panel loads, so the plugin imports
 * only @dockflow/lib and its own functions — never the client. The
 * PTY itself is the server `/api/terminal` WebSocket, reached through
 * the lib remote-servers endpoint helper.
 */
export interface TerminalHost {
  useSession: () => { data: TerminalSession | null; isPending: boolean };
  translate: (key: string, options?: Record<string, unknown>) => string;
  activePanelId: () => string | null;
  openBrowserTab: (url: string) => void;
  openTerminalSession: (options?: {
    direction?: 'right' | 'below' | undefined;
    fromPanelId?: string | undefined;
    profile?: string | undefined;
  }) => void;
  notifyBackgroundTask: (input: TerminalBackgroundTask) => void;
}
