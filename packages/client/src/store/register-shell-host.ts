import { registerShellHost } from '@dockflow/lib/shell-host/register-shell-host';
import { isShellElementVisible } from '@/lib/shell-layout';
import { activeFilePathFromPanelId, useAppStore } from './app-store';

/**
 * Register the app store as the lib shell host (settings/toolbar engines
 * live in @dockflow/lib; the store stays in the client). Imported for
 * side effect by the settings/toolbar shims, so registration happens
 * before either engine runs. The i18n members register in the settings
 * shim, keeping toolbar-only importers free of the i18n graph.
 */
registerShellHost({
  activePanelId: () => useAppStore.getState().activePanelId,
  subscribeActivePanel: (listener) =>
    useAppStore.subscribe((state) => listener(state.activePanelId)),
  activeFilePath: activeFilePathFromPanelId,
  dirtyFileCount: () =>
    Object.values(useAppStore.getState().dirtyFiles ?? {}).filter(Boolean).length,
  setResolvedTheme: (theme) => useAppStore.getState().setResolvedTheme(theme),
  resolvedTheme: () => useAppStore.getState().resolvedTheme,
  subscribeResolvedTheme: (listener) =>
    useAppStore.subscribe((state) => listener(state.resolvedTheme)),
  setOmnibarLocation: (location) => useAppStore.getState().setOmnibarLocation(location),
  omnibarLocation: () => useAppStore.getState().omnibarLocation,
  subscribeOmnibarLocation: (listener) =>
    useAppStore.subscribe((state) => listener(state.omnibarLocation)),
  setTabDisplay: (display) => useAppStore.getState().setTabDisplay(display),
  setPinnedPanels: (ids) => useAppStore.getState().setPinnedPanels(ids),
  shellLayoutState: () => {
    const state = useAppStore.getState();
    return { config: state.shellLayout, customized: state.shellLayoutCustomized };
  },
  setShellLayout: (config, customized) => useAppStore.getState().setShellLayout(config, customized),
  subscribeShellLayout: (listener) => useAppStore.subscribe((state) => listener(state.shellLayout)),
  selectedShellInstance: () => useAppStore.getState().selectedShellInstance,
  setSelectedShellInstance: (instanceId) =>
    useAppStore.getState().setSelectedShellInstance(instanceId),
  subscribeSelectedShellInstance: (listener) =>
    useAppStore.subscribe((state) => listener(state.selectedShellInstance)),
  setShellEditMode: (edit) => useAppStore.getState().setShellEditMode(edit),
  shellEditMode: () => useAppStore.getState().shellEditMode,
  subscribeShellEditMode: (listener) =>
    useAppStore.subscribe((state) => listener(state.shellEditMode)),
  zenMode: () => useAppStore.getState().zenMode,
  subscribeZenMode: (listener) => useAppStore.subscribe((state) => listener(state.zenMode)),
  omnibarVisible: () => {
    const state = useAppStore.getState();
    return (
      isShellElementVisible(state.shellLayout, 'omnibar') ||
      state.omnibarLocation === 'floating' ||
      state.omnibarLocation === 'activity-bar'
    );
  },
  subscribeOmnibarVisible: (listener) => useAppStore.subscribe(() => listener()),
  openAuthDialog: () => useAppStore.getState().setAuthDialogOpen(true),
});
