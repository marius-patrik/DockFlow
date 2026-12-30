import type { TerminalHost } from './terminal-host-types';

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const terminalHostState: { host: TerminalHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    translate: (key) => key,
    notifyBackgroundTask: () => {},
    openBrowserTab: () => {},
    openTerminalSession: () => {},
  },
};
