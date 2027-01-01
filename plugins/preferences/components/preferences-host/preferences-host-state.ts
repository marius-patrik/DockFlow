import { PANEL_IDS, type PanelId } from '@dockflow/lib/panel-ids';
import { defaultShellLayout } from '@dockflow/lib/shell-layout';
import type { ComponentType } from 'react';
import type {
  PanelIconProps,
  PreferencesApi,
  PreferencesClient,
  PreferencesClientQuery,
  PreferencesHost,
  PreferencesMutationProcedure,
  PreferencesQueryProcedure,
} from './preferences-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): PreferencesQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['preferences-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Preferences host is not registered');
      },
    }),
    queryKey: () => ['preferences-host-unregistered'],
  } as PreferencesQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): PreferencesMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('Preferences host is not registered');
      },
    }),
  } as PreferencesMutationProcedure<Input, Output>;
}

function unregisteredClientQuery<Input, Output>(): PreferencesClientQuery<Input, Output> {
  return {
    query: async (): Promise<Output> => {
      throw new Error('Preferences host is not registered');
    },
  };
}

const unregisteredApi: PreferencesApi = {
  settings: { get: unregisteredQuery(), save: unregisteredMutation() },
  admin: { status: unregisteredQuery() },
  plugins: {
    state: unregisteredQuery(),
    setEnabled: unregisteredMutation(),
    setOrder: unregisteredMutation(),
    reset: unregisteredMutation(),
  },
  wallpaper: { upload: unregisteredMutation() },
  lsp: {
    servers: unregisteredQuery(),
    install: unregisteredMutation(),
    restart: unregisteredMutation(),
    stop: unregisteredMutation(),
  },
};

const unregisteredClient: PreferencesClient = {
  settings: { get: unregisteredClientQuery() },
};

const emptyIcon: ComponentType<PanelIconProps> = () => null;
const emptyPanelIcons = Object.fromEntries(PANEL_IDS.map((id) => [id, emptyIcon])) as Record<
  PanelId,
  ComponentType<PanelIconProps>
>;

const emptyEditor = async () => ({ default: () => null });

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const preferencesHostState: { host: PreferencesHost } = {
  host: {
    useSession: () => ({ data: null }),
    usePreferencesApi: () => unregisteredApi,
    usePreferencesClient: () => unregisteredClient,
    usePinnedPanels: () => [],
    useActivePanelId: () => null,
    useShellLayoutState: () => ({ config: defaultShellLayout(), customized: false }),
    openPanel: () => undefined,
    panelTitle: (id) => id,
    panelIcons: emptyPanelIcons,
    useWindowsMeta: () => ({ rules: [], workspaces: [] }),
    setWindowRule: () => undefined,
    updateWindowRule: () => undefined,
    clearWindowRule: () => undefined,
    reorderWindowRule: () => undefined,
    loadThemeEditor: emptyEditor,
    loadLayoutEditor: emptyEditor,
    loadProfileStackEditor: emptyEditor,
    loadContextMenuEditor: emptyEditor,
    loadHostAccessAdmin: emptyEditor,
    loadAccountErasure: emptyEditor,
    loadWorkspaceInvites: emptyEditor,
    loadRemoteServerSettings: emptyEditor,
    loadJsonValuesView: emptyEditor,
    prefetchJsonView: () => undefined,
  },
};
