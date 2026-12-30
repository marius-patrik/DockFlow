/** Signed-in user the Terminal panel gate and storage keys need. */
export interface TerminalSession {
  user: { id: string };
}

/** Long-command background notification the shell raises for the panel. */
export interface TerminalBackgroundTask {
  panelId: string;
  outcome: 'complete' | 'failed';
  title: string;
  description?: string | undefined;
  openLabel: string;
  durationMs?: number | undefined;
}

/** Open an additional terminal session tab/split in the shell. */
export interface TerminalOpenSessionOptions {
  direction?: 'right' | 'below' | undefined;
  fromPanelId?: string | undefined;
  profile?: string | undefined;
}

/**
 * The client shell's half of the Terminal panel, registered by the
 * client before the panel loads (store/register-terminal-host):
 * session, imperative translation for socket/OSC callbacks,
 * background-task notification, browser-tab opening for terminal
 * links, and new-session tab creation. Resolved theme and the active
 * panel come from the lib shell host. Every member has a
 * signed-out/local-only default, so the panel degrades
 * before/without registration (core boots with the plugin absent).
 */
export interface TerminalHost {
  useSession: () => { data: TerminalSession | null | undefined; isPending: boolean };
  translate: (key: string, options?: Record<string, string | number>) => string;
  notifyBackgroundTask: (input: TerminalBackgroundTask) => void;
  openBrowserTab: (options: { url: string }) => void;
  openTerminalSession: (options?: TerminalOpenSessionOptions) => void;
}
