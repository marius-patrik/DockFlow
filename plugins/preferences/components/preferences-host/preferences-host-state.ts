import { defaultShellLayout } from '@dockflow/lib/shell-layout';
import { defaultWindowsMeta } from '@dockflow/lib/window-manager/workspace-model';
import type { PreferencesHost } from './preferences-host-types';

const unregistered = (): never => {
  throw new Error('Preferences host not registered: server settings API unavailable');
};

const EmptyView = () => null;

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). Signed-out defaults:
 * the editor renders local values and no sub-editor views. */
export const preferencesHostState: { host: PreferencesHost } = {
  host: {
    useSession: () => ({ data: null }),
    useAdminStatus: () => ({ data: undefined }),
    useServerSettings: () => ({ data: undefined }),
    useSettingsApi: () => ({ saveSettings: unregistered, fetchServerSettings: unregistered }),
    usePluginsApi: () => ({
      state: {
        data: undefined,
        isPending: false,
        isError: false,
        isFetching: false,
        error: null,
        refetch: async () => undefined,
      },
      setEnabled: { mutate: unregistered, mutateAsync: unregistered, isPending: false },
      setOrder: { mutate: unregistered, mutateAsync: unregistered, isPending: false },
      reset: { mutate: unregistered, mutateAsync: unregistered, isPending: false },
    }),
    useWallpaperUpload: () => ({
      mutate: unregistered,
      mutateAsync: unregistered,
      isPending: false,
    }),
    useShellLayout: () => defaultShellLayout(),
    usePinnedPanels: () => [],
    useActivePanelId: () => null,
    useShowSearchInput: () => false,
    setAuthDialogOpen: () => undefined,
    setShellEditMode: () => undefined,
    panelIcons: {} as PreferencesHost['panelIcons'],
    panelTitle: (id) => id,
    windowRules: {
      useWindowsMeta: () => defaultWindowsMeta(),
      clearWindowRule: () => undefined,
      reorderWindowRule: () => undefined,
      setWindowRule: () => undefined,
      updateWindowRule: () => undefined,
    },
    subEditors: {
      ThemeEditor: EmptyView,
      ProfileStackEditor: EmptyView,
      ContextMenuEditor: EmptyView,
      LanguageServersSettings: EmptyView,
      HostAccessAdmin: EmptyView,
      AccountErasure: EmptyView,
      WorkspaceInvites: EmptyView,
      RemoteServerSettings: EmptyView,
      JsonValuesView: EmptyView,
    },
    prefetchSubEditors: {
      themeEditor: () => undefined,
      profileEditor: () => undefined,
      contextMenuEditor: () => undefined,
      languageServers: () => undefined,
      jsonView: () => undefined,
    },
  },
};
