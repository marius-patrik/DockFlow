import type { PanelId } from '@dockflow/lib/panel-ids';
import type { PluginStateFact, PluginUiScope } from '@dockflow/lib/plugins/build-plugin-rows';
import type { SettingsValues } from '@dockflow/lib/settings';
import type { ShellLayoutConfig } from '@dockflow/lib/shell-layout';
import type { WindowRule } from '@dockflow/lib/window-manager/window-rules';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { ComponentType } from 'react';

/** Signed-in user the Preferences panel's account-scoped state needs. */
export interface PreferencesSession {
  user: { id: string };
}

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey keep the cache keys identical to the shell's. Output
 * shapes are declared here for the fields the panel reads; the client
 * glue asserts every declared procedure name against the real
 * router, so drift fails typecheck at registration, never at runtime.
 */
export interface PreferencesQueryProcedure<Input, Output> {
  queryOptions: (...args: Input extends void ? [] : [input: Input]) => UseQueryOptions<
    Output,
    Error,
    Output,
    readonly unknown[]
  > & {
    queryKey: readonly unknown[];
  };
  queryKey: (...args: Input extends void ? [] : [input?: Partial<Input>]) => readonly unknown[];
}

/** One server mutation procedure, same registration contract as queries. */
export interface PreferencesMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

/** One imperative server query (client.<ns>.<name>.query). */
export interface PreferencesClientQuery<Input, Output> {
  query: (...args: Input extends void ? [] : [input: Input]) => Promise<Output>;
}

/** settings.get answer: the account settings record and its base stamp. */
export interface SettingsRecordAnswer {
  data: Record<string, unknown> | null;
  updatedAt: string | null;
  version: number | null;
}

/** settings.save answer: the new base stamp, or the stored record
 * as `conflict` data when the save's base was stale (no 409). */
export interface SettingsSaveAnswer {
  updatedAt: string;
  version: number;
  conflict: {
    data: Record<string, unknown>;
    updatedAt: string;
    version: number | null;
  } | null;
}

/** admin.status answer fields the panel reads (host-access gating). */
export interface AdminStatusAnswer {
  isOwner: boolean;
}

/** wallpaper.upload answer: the stored wallpaper URL. */
export interface WallpaperUploadAnswer {
  url: string;
}

/** lsp.servers entry fields the language-servers view reads. */
export interface LanguageServerFact {
  id: string;
  label: string;
  languages: string[];
  source: string | null;
  version: string | null;
  state: string;
  installable: boolean;
  installHint: string | null;
  stderrTail: string[];
  lastError: string | null;
  openDocuments: number;
  diagnostics: { files: number; errors: number; warnings: number };
  workspaceRoot?: string;
}

/** lsp.servers answer. */
export interface LanguageServersAnswer {
  servers: LanguageServerFact[];
}

/** lsp.install answer fields the toast reads. */
export interface LanguageServerInstallAnswer {
  hint?: string | null;
  source?: string | null;
}

/**
 * Server API the Preferences panel and its editors call through
 * React Query (12 procedures: settings get/save, admin status,
 * plugins state/setEnabled/setOrder/reset, wallpaper upload, lsp
 * servers/install/restart/stop), named as in the router. The client
 * registers the tRPC-backed implementation; the plugin never imports
 * the client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface PreferencesApi {
  settings: {
    get: PreferencesQueryProcedure<void, SettingsRecordAnswer>;
    save: PreferencesMutationProcedure<
      {
        data: SettingsValues;
        baseUpdatedAt: string | undefined;
        baseVersion?: number | null | undefined;
      },
      SettingsSaveAnswer
    >;
  };
  admin: {
    status: PreferencesQueryProcedure<void, AdminStatusAnswer>;
  };
  plugins: {
    state: PreferencesQueryProcedure<void, PluginStateFact>;
    setEnabled: PreferencesMutationProcedure<
      { scope: PluginUiScope; pluginId: string; enabled: boolean | null },
      PluginStateFact
    >;
    setOrder: PreferencesMutationProcedure<
      { scope: PluginUiScope; order: string[] },
      PluginStateFact
    >;
    reset: PreferencesMutationProcedure<{ scope: PluginUiScope }, PluginStateFact>;
  };
  wallpaper: {
    upload: PreferencesMutationProcedure<{ dataBase64: string }, WallpaperUploadAnswer>;
  };
  lsp: {
    servers: PreferencesQueryProcedure<void, LanguageServersAnswer>;
    install: PreferencesMutationProcedure<{ serverId: string }, LanguageServerInstallAnswer>;
    restart: PreferencesMutationProcedure<{ serverId: string }, unknown>;
    stop: PreferencesMutationProcedure<{ serverId: string }, unknown>;
  };
}

/** Imperative tRPC client half: the settings record re-read on conflict. */
export interface PreferencesClient {
  settings: {
    get: PreferencesClientQuery<void, SettingsRecordAnswer>;
  };
}

/** Panel icon props the pinned/dock previews pass. */
export interface PanelIconProps {
  size?: number;
  className?: string;
  animateOnHover?: boolean;
}

/** Windows meta fields the window-rules editor reads. */
export interface WindowsMetaFact {
  rules: WindowRule[];
  workspaces: { id: string; name: string }[];
}

/** A lazily loaded shell/appearance editor component (no props). */
export type EditorLoader = () => Promise<{ default: ComponentType }>;

/**
 * The client shell's half of the Preferences panel, registered by the
 * client before the panel, its editors or the settings button load
 * (store/register-preferences-host): session, the server API above,
 * the imperative settings client, the shell store slices the editors
 * read reactively (pinned panels, active panel, shell layout), panel
 * opening/titles/icons, the window-rules store, and the lazily
 * loaded shell/appearance editors the panel hosts (theme, profile
 * stack, context menu, host access, account erasure, workspace
 * invites, remote servers, Monaco JSON values). Shell components and
 * functions (AppSearchInput, Tip, PanelStates, ui, settings/theme
 * engines, keybindings, omnibar, toolbar) live in @dockflow/lib and
 * are imported directly; shell edit mode and the auth dialog come
 * from the lib shell host. Every member has a signed-out / local-only
 * default, so the panel degrades before/without registration (core
 * boots with the plugin absent).
 */
export interface PreferencesHost {
  useSession: () => { data: PreferencesSession | null | undefined };
  usePreferencesApi: () => PreferencesApi;
  usePreferencesClient: () => PreferencesClient;
  /** Pinned panel ids, reactive (app store). */
  usePinnedPanels: () => string[];
  /** Active panel id, reactive (app store). */
  useActivePanelId: () => string | null;
  /** Shell layout config + customised flag, reactive (app store). */
  useShellLayoutState: () => { config: ShellLayoutConfig; customized: boolean };
  /** Open (or reveal) a panel tab. */
  openPanel: (id: PanelId) => void;
  /** Localised panel title for a panel id. */
  panelTitle: (id: string) => string;
  /** Panel icons by panel id (shell icon registry). */
  panelIcons: Record<PanelId, ComponentType<PanelIconProps>>;
  /** Window rules + workspace slots, reactive (layout store). */
  useWindowsMeta: () => WindowsMetaFact;
  setWindowRule: (rule: WindowRule) => void;
  updateWindowRule: (originalMatch: string, rule: WindowRule) => void;
  clearWindowRule: (match: string) => void;
  reorderWindowRule: (match: string, delta: -1 | 1) => void;
  loadThemeEditor: EditorLoader;
  loadLayoutEditor: EditorLoader;
  loadProfileStackEditor: EditorLoader;
  loadContextMenuEditor: EditorLoader;
  loadHostAccessAdmin: EditorLoader;
  loadAccountErasure: EditorLoader;
  loadWorkspaceInvites: EditorLoader;
  loadRemoteServerSettings: EditorLoader;
  loadJsonValuesView: () => Promise<{
    default: ComponentType<{ values: SettingsValues }>;
  }>;
  /** Warm the Monaco chunks behind the JSON values view. */
  prefetchJsonView: () => void;
}
