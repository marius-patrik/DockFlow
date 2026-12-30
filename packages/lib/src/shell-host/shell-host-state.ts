import type { ShellHost } from './shell-host-types';

/** Mutable registry behind register/get/on-registered (one module, so
 * every lib consumer shares the single registered host). */
export const shellHostState: {
  host: ShellHost;
  registered: boolean;
  listeners: Set<(host: ShellHost) => void>;
} = {
  host: {
    activePanelId: () => null,
    subscribeActivePanel: () => () => {},
    activeFilePath: () => null,
    dirtyFileCount: () => 0,
    setResolvedTheme: () => {},
    setOmnibarLocation: () => {},
    setTabDisplay: () => {},
    setPinnedPanels: () => {},
    shellLayoutState: () => null,
    setShellLayout: () => {},
    language: () => undefined,
    ensureLanguage: () => {},
  },
  registered: false,
  listeners: new Set(),
};
