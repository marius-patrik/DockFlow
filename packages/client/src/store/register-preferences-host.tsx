import { registerAppearanceHost } from '@dockflow/plugin-appearance/components/appearance-host/register-appearance-host';
import { registerPreferencesHost } from '@dockflow/plugin-preferences/components/preferences-host/register-preferences-host';
import { SettingsPanel } from '@dockflow/plugin-preferences/components/SettingsPanel';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy } from 'react';
import { PANEL_ICONS } from '@/components/panel-icons';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import {
  clearWindowRule,
  panelTitle,
  reorderWindowRule,
  setWindowRule,
  updateWindowRule,
  useWindowsMeta,
} from '@/lib/layout';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppSearchInputVisible } from '@/lib/use-app-search-input';
import { useAppStore } from '@/store/app-store';
import './register-shell-host';

/**
 * Register the client shell as the Preferences plugin's host (session,
 * server settings/plugins/wallpaper API, shell store slices, panel
 * icons/titles, other domains' sub-editor views): the editor lives in
 * @dockflow/plugin-preferences and imports @dockflow/lib directly,
 * never the client. Imported by the panel registry loaders before the
 * Preferences/Appearance panel modules, so registration happens
 * before they render.
 *
 * Heavy sub-views stay code-split out of the Settings chunk (Monaco
 * only for the JSON tab, theme editor, colour picker); nav
 * hover/focus prefetches them via prefetchSubEditors.
 */
const ThemeEditor = lazy(() =>
  import('@dockflow/plugin-appearance/components/ThemeEditor').then((module) => ({
    default: module.ThemeEditor,
  })),
);
const ProfileStackEditor = lazy(() =>
  import('@/components/ProfileStackEditor').then((module) => ({
    default: module.ProfileStackEditor,
  })),
);
const ContextMenuEditor = lazy(() =>
  import('@/components/ContextMenuEditor').then((module) => ({
    default: module.ContextMenuEditor,
  })),
);
const LanguageServersSettings = lazy(() =>
  import('@dockflow/plugin-preferences/components/LanguageServersSettings').then((module) => ({
    default: module.LanguageServersSettings,
  })),
);
const HostAccessAdmin = lazy(() =>
  import('@dockflow/plugin-remote/components/HostAccessAdmin').then((module) => ({
    default: module.HostAccessAdmin,
  })),
);
const AccountErasure = lazy(() =>
  import('@/components/AccountErasure').then((module) => ({
    default: module.AccountErasure,
  })),
);
const WorkspaceInvites = lazy(() =>
  import('@/components/WorkspaceInvites').then((module) => ({
    default: module.WorkspaceInvites,
  })),
);
const RemoteServerSettings = lazy(() =>
  import('@dockflow/plugin-remote/components/RemoteServerSwitcher').then((module) => ({
    default: module.RemoteServerSettings,
  })),
);
const JsonValuesView = lazy(async () => {
  const [{ default: Editor }, { useMonacoOptions, useMonacoTheme }] = await Promise.all([
    import('@monaco-editor/react'),
    import('@dockflow/plugin-code/functions/monaco'),
  ]);
  return {
    default: function JsonValuesView({ values }: { values: Record<string, unknown> }) {
      const monacoTheme = useMonacoTheme();
      const monacoOptions = useMonacoOptions({ readOnly: true });
      return (
        <Editor
          language="json"
          theme={monacoTheme}
          value={JSON.stringify(values, null, 2)}
          options={monacoOptions}
        />
      );
    },
  };
});

registerPreferencesHost({
  useSession: () => {
    const { data } = useSession();
    return { data: data ?? null };
  },
  useAdminStatus: (enabled) => {
    const trpc = useTRPC();
    return useQuery({ ...trpc.admin.status.queryOptions(), enabled });
  },
  useServerSettings: (enabled) => {
    const trpc = useTRPC();
    const query = useQuery({ ...trpc.settings.get.queryOptions(), enabled });
    return {
      data: query.data
        ? {
            data: query.data.data as Record<string, unknown> | null,
            updatedAt: query.data.updatedAt,
            version: query.data.version,
          }
        : undefined,
    };
  },
  useSettingsApi: () => {
    const client = useTRPCClient();
    return {
      saveSettings: (input) =>
        client.settings.save.mutate({
          data: input.data,
          ...(input.baseUpdatedAt !== undefined ? { baseUpdatedAt: input.baseUpdatedAt } : {}),
          ...(input.baseVersion !== undefined ? { baseVersion: input.baseVersion } : {}),
        }),
      fetchServerSettings: async () => {
        const record = await client.settings.get.query();
        return {
          data: record.data as Record<string, unknown> | null,
          updatedAt: record.updatedAt,
          version: record.version,
        };
      },
    };
  },
  usePluginsApi: (options) => {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const onSuccess = (result: Parameters<typeof options.onSuccess>[0]) => {
      queryClient.setQueryData(trpc.plugins.state.queryKey(), result);
      options.onSuccess(result);
    };
    const mutationOptions = { onSuccess, onError: options.onError };
    return {
      state: useQuery(trpc.plugins.state.queryOptions()),
      setEnabled: useMutation(trpc.plugins.setEnabled.mutationOptions(mutationOptions)),
      setOrder: useMutation(trpc.plugins.setOrder.mutationOptions(mutationOptions)),
      reset: useMutation(trpc.plugins.reset.mutationOptions(mutationOptions)),
    };
  },
  useWallpaperUpload: () => {
    const trpc = useTRPC();
    return useMutation(trpc.wallpaper.upload.mutationOptions());
  },
  useShellLayout: () => useAppStore((state) => state.shellLayout),
  usePinnedPanels: () => useAppStore((state) => state.pinnedPanels),
  useActivePanelId: () => useAppStore((state) => state.activePanelId),
  useShowSearchInput: () => useAppSearchInputVisible(),
  setAuthDialogOpen: (open) => useAppStore.getState().setAuthDialogOpen(open),
  setShellEditMode: (edit) => useAppStore.getState().setShellEditMode(edit),
  panelIcons: PANEL_ICONS,
  panelTitle,
  windowRules: {
    useWindowsMeta,
    clearWindowRule,
    reorderWindowRule,
    setWindowRule,
    updateWindowRule,
  },
  subEditors: {
    ThemeEditor,
    ProfileStackEditor,
    ContextMenuEditor,
    LanguageServersSettings,
    HostAccessAdmin,
    AccountErasure,
    WorkspaceInvites,
    RemoteServerSettings,
    JsonValuesView,
  },
  prefetchSubEditors: {
    themeEditor: () => void import('@dockflow/plugin-appearance/components/ThemeEditor'),
    profileEditor: () => void import('@/components/ProfileStackEditor'),
    contextMenuEditor: () => void import('@/components/ContextMenuEditor'),
    languageServers: () => void import('@dockflow/plugin-preferences/components/LanguageServersSettings'),
    jsonView: () => {
      fireAndForget('preload monaco editor module', import('@monaco-editor/react'));
      fireAndForget('preload monaco module', import('@dockflow/plugin-code/functions/monaco'));
    },
  },
});

/** The Appearance panel renders the Preferences editor with
 * surface='appearance' through its host registry. */
registerAppearanceHost({ SettingsEditor: SettingsPanel });
