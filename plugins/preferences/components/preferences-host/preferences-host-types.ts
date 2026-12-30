import type { PanelId } from '@dockflow/lib/panel-ids';
import type { SettingsValues } from '@dockflow/lib/settings';
import type { ShellLayoutConfig } from '@dockflow/lib/shell-layout';
import type { WindowRule } from '@dockflow/lib/window-manager/window-rules';
import type { WindowsMeta } from '@dockflow/lib/window-manager/workspace-model';
import type { ComponentType } from 'react';
import type { PluginStateFact, PluginUiScope } from '../../functions/build-plugin-rows';

/** Signed-in user the Preferences/Appearance editor needs. */
export interface PreferencesSession {
  user: { id: string };
}

/** Server settings record as the settings router returns it. */
export interface ServerSettingsRecord {
  data: SettingsValues | null;
  updatedAt: string | null;
  version: number | null;
}

export interface SaveSettingsInput {
  data: SettingsValues;
  baseUpdatedAt: string | undefined;
  baseVersion: number | undefined;
}

export interface SaveSettingsResult {
  updatedAt: string;
  version: number;
}

/** react-query-shaped result the editor reads (structural subset). */
export interface HostQuery<T> {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

export interface HostMutation<TInput, TResult> {
  mutate: (input: TInput) => void;
  mutateAsync: (input: TInput) => Promise<TResult>;
  isPending: boolean;
}

/** Window-rule store surface (shell layout state in the client). */
export interface WindowRulesHost {
  useWindowsMeta: () => WindowsMeta;
  clearWindowRule: (match: string) => void;
  reorderWindowRule: (match: string, direction: -1 | 1) => void;
  setWindowRule: (rule: WindowRule) => void;
  updateWindowRule: (match: string, rule: WindowRule) => void;
}

/**
 * Host registry for the Preferences plugin (row 63, issue #319): the
 * editor components live in the plugin and import @dockflow/lib
 * directly; session, the server settings/plugins/wallpaper API, shell
 * store slices, panel icons/titles and the other domains' sub-editor
 * views reach them through this registry, which the client registers
 * before the panel loads. The Appearance panel (row 64) renders the
 * same editor with surface='appearance' through its own host.
 */
export interface PreferencesHost {
  useSession: () => { data: PreferencesSession | null };
  useAdminStatus: (enabled: boolean) => { data: { isOwner: boolean } | undefined };
  useServerSettings: (enabled: boolean) => { data: ServerSettingsRecord | undefined };
  useSettingsApi: () => {
    saveSettings: (input: SaveSettingsInput) => Promise<SaveSettingsResult>;
    fetchServerSettings: () => Promise<ServerSettingsRecord>;
  };
  usePluginsApi: (options: {
    onSuccess: (result: PluginStateFact) => void;
    onError: (error: { message: string }) => void;
  }) => {
    state: HostQuery<PluginStateFact>;
    setEnabled: HostMutation<
      { scope: PluginUiScope; pluginId: string; enabled: boolean | null },
      PluginStateFact
    >;
    setOrder: HostMutation<{ scope: PluginUiScope; order: string[] }, PluginStateFact>;
    reset: HostMutation<{ scope: PluginUiScope }, PluginStateFact>;
  };
  useWallpaperUpload: () => HostMutation<{ dataBase64: string }, { url: string }>;
  useShellLayout: () => ShellLayoutConfig;
  usePinnedPanels: () => string[];
  useActivePanelId: () => string | null;
  useShowSearchInput: () => boolean;
  setAuthDialogOpen: (open: boolean) => void;
  setShellEditMode: (edit: boolean) => void;
  panelIcons: Record<
    PanelId,
    ComponentType<{ className?: string; size?: number; animateOnHover?: boolean }>
  >;
  panelTitle: (id: string) => string;
  windowRules: WindowRulesHost;
  /** Other domains' sub-editor views, lazy in the client. */
  subEditors: {
    ThemeEditor: ComponentType;
    ProfileStackEditor: ComponentType;
    ContextMenuEditor: ComponentType;
    LanguageServersSettings: ComponentType;
    HostAccessAdmin: ComponentType;
    AccountErasure: ComponentType;
    WorkspaceInvites: ComponentType;
    RemoteServerSettings: ComponentType;
    JsonValuesView: ComponentType<{ values: SettingsValues }>;
  };
  /** Prefetch hooks for the lazy sub-editors (nav hover/focus). */
  prefetchSubEditors: {
    themeEditor: () => void;
    profileEditor: () => void;
    contextMenuEditor: () => void;
    languageServers: () => void;
    jsonView: () => void;
  };
}
