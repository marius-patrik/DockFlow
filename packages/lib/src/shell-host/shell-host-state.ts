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
    resolvedTheme: () => 'dark',
    subscribeResolvedTheme: () => () => {},
    setOmnibarLocation: () => {},
    omnibarLocation: () => 'header',
    subscribeOmnibarLocation: () => () => {},
    setTabDisplay: () => {},
    setPinnedPanels: () => {},
    shellLayoutState: () => null,
    setShellLayout: () => {},
    subscribeShellLayout: () => () => {},
    selectedShellInstance: () => null,
    setSelectedShellInstance: () => {},
    subscribeSelectedShellInstance: () => () => {},
    setShellEditMode: () => {},
    shellEditMode: () => false,
    subscribeShellEditMode: () => () => {},
    zenMode: () => false,
    subscribeZenMode: () => () => {},
    omnibarVisible: () => true,
    subscribeOmnibarVisible: () => () => {},
    openAuthDialog: () => {},
    openPanel: () => {},
    translate: (key) => key,
    language: () => undefined,
    ensureLanguage: () => {},
  },
  registered: false,
  listeners: new Set(),
};
