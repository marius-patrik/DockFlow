import type { TerminalHost } from './terminal-host-types';

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). Unregistered defaults
 * are the signed-out shell: no session, keys render as themselves,
 * shell actions no-op — core boots with the plugin host absent. */
export const terminalHostState: { host: TerminalHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    translate: (key) => key,
    activePanelId: () => 'terminal',
    openBrowserTab: () => {},
    openTerminalSession: () => {},
    notifyBackgroundTask: () => {},
  },
};
