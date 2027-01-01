import type {
  PreferencesApi,
  PreferencesClient,
  PreferencesClientQuery,
  PreferencesMutationProcedure,
  PreferencesQueryProcedure,
} from '@dockflow/plugin-preferences/components/preferences-host/preferences-host-types';
import { registerPreferencesHost } from '@dockflow/plugin-preferences/components/preferences-host/register-preferences-host';
import { createElement, useMemo } from 'react';
import { PANEL_ICONS } from '@/components/panel-icons';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import {
  clearWindowRule,
  openPanel,
  panelTitle,
  reorderWindowRule,
  setWindowRule,
  updateWindowRule,
  useWindowsMeta,
} from '@/lib/layout';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from './app-store';
import './register-shell-host';

/**
 * Register the client shell as the Preferences plugin's host (session,
 * tRPC settings/admin/plugins/wallpaper/lsp API, imperative settings
 * client, shell store slices, panel opening/titles/icons, window
 * rules, and the lazily loaded shell/appearance editors): the
 * Preferences panel, its settings components and the settings button
 * live in @dockflow/plugin-preferences and import @dockflow/lib
 * directly, never the client. Imported by the panel registry, the
 * appearance host glue and the shell settings-button surfaces before
 * the plugin module, so registration happens before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/queryKey keep the shell's cache keys.
 * The compile-time checks assert every declared procedure name
 * against the real router's namespaces, so router drift fails
 * typecheck here instead of at runtime. Answers are the server's own
 * shapes; the plugin declares the fields it reads, so the adapters
 * cast each procedure once.
 */
type DeclaredApi = PreferencesApi;
type DeclaredClient = PreferencesClient;

// Every declared procedure exists on the router, namespace by namespace.
type NamesCheck<DeclaredNs, RouterNs> = keyof DeclaredNs extends keyof RouterNs ? true : never;
const procedureChecks: [
  NamesCheck<DeclaredApi['settings'], RouterOutputs['settings']>,
  NamesCheck<DeclaredApi['admin'], RouterOutputs['admin']>,
  NamesCheck<DeclaredApi['plugins'], RouterOutputs['plugins']>,
  NamesCheck<DeclaredApi['wallpaper'], RouterOutputs['wallpaper']>,
  NamesCheck<DeclaredApi['lsp'], RouterOutputs['lsp']>,
  NamesCheck<DeclaredClient['settings'], RouterOutputs['settings']>,
] = Array.from({ length: 6 }, () => true) as never;

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): PreferencesQueryProcedure<I, O> {
  return procedure as PreferencesQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): PreferencesMutationProcedure<I, O> {
  return procedure as PreferencesMutationProcedure<I, O>;
}

function clientQuery<I, O>(procedure: unknown): PreferencesClientQuery<I, O> {
  return procedure as PreferencesClientQuery<I, O>;
}

registerPreferencesHost({
  useSession: () => {
    const { data } = useSession();
    return { data: data ?? null };
  },
  usePreferencesApi: () => {
    const trpc = useTRPC();
    return useMemo<PreferencesApi>(
      () => ({
        settings: {
          get: query(trpc.settings.get),
          save: mutation(trpc.settings.save),
        },
        admin: {
          status: query(trpc.admin.status),
        },
        plugins: {
          state: query(trpc.plugins.state),
          setEnabled: mutation(trpc.plugins.setEnabled),
          setOrder: mutation(trpc.plugins.setOrder),
          reset: mutation(trpc.plugins.reset),
        },
        wallpaper: {
          upload: mutation(trpc.wallpaper.upload),
        },
        lsp: {
          servers: query(trpc.lsp.servers),
          install: mutation(trpc.lsp.install),
          restart: mutation(trpc.lsp.restart),
          stop: mutation(trpc.lsp.stop),
        },
      }),
      [trpc],
    );
  },
  usePreferencesClient: () => {
    const client = useTRPCClient();
    return useMemo<PreferencesClient>(
      () => ({
        settings: {
          get: clientQuery(client.settings.get),
        },
      }),
      [client],
    );
  },
  usePinnedPanels: () => useAppStore((state) => state.pinnedPanels),
  useActivePanelId: () => useAppStore((state) => state.activePanelId),
  useShellLayoutState: () => {
    const config = useAppStore((state) => state.shellLayout);
    const customized = useAppStore((state) => state.shellLayoutCustomized);
    return useMemo(() => ({ config, customized }), [config, customized]);
  },
  openPanel: (id) => openPanel(id),
  panelTitle: (id) => panelTitle(id),
  panelIcons: PANEL_ICONS,
  useWindowsMeta: () => useWindowsMeta(),
  setWindowRule: (rule) => setWindowRule(rule),
  updateWindowRule: (originalMatch, rule) => updateWindowRule(originalMatch, rule),
  clearWindowRule: (match) => clearWindowRule(match),
  reorderWindowRule: (match, delta) => reorderWindowRule(match, delta),
  loadThemeEditor: () =>
    import('@dockflow/plugin-appearance/components/ThemeEditor').then((module) => ({
      default: module.ThemeEditor,
    })),
  loadLayoutEditor: () =>
    import('./register-shell-host')
      .then(() => import('@dockflow/plugin-layout/components/LayoutEditorPanel'))
      .then((module) => ({
        default: module.LayoutEditorPanel,
      })),
  loadProfileStackEditor: () =>
    import('@/components/ProfileStackEditor').then((module) => ({
      default: module.ProfileStackEditor,
    })),
  loadContextMenuEditor: () =>
    import('@/components/ContextMenuEditor').then((module) => ({
      default: module.ContextMenuEditor,
    })),
  loadHostAccessAdmin: () =>
    import('./register-remote-host')
      .then(() => import('@dockflow/plugin-remote/components/HostAccessAdmin'))
      .then((module) => ({
        default: module.HostAccessAdmin,
      })),
  loadAccountErasure: () =>
    import('@/components/AccountErasure').then((module) => ({
      default: module.AccountErasure,
    })),
  loadWorkspaceInvites: () =>
    import('@/components/WorkspaceInvites').then((module) => ({
      default: module.WorkspaceInvites,
    })),
  loadRemoteServerSettings: () =>
    import('./register-remote-host')
      .then(() => import('@dockflow/plugin-remote/components/RemoteServerSwitcher'))
      .then((module) => ({
        default: module.RemoteServerSettings,
      })),
  loadJsonValuesView: async () => {
    const [{ default: Editor }, { useMonacoOptions }, { useMonacoTheme }] = await Promise.all([
      import('@monaco-editor/react'),
      import('@/lib/use-monaco-options'),
      import('@/lib/use-monaco-theme'),
    ]);
    return {
      default: function JsonValuesView({ values }: { values: Record<string, unknown> }) {
        const monacoTheme = useMonacoTheme();
        const monacoOptions = useMonacoOptions({ readOnly: true });
        return createElement(Editor, {
          language: 'json',
          theme: monacoTheme,
          value: JSON.stringify(values, null, 2),
          options: monacoOptions,
        });
      },
    };
  },
  prefetchJsonView: () => {
    fireAndForget('preload monaco editor module', import('@monaco-editor/react'));
    fireAndForget('preload monaco module', import('@dockflow/plugin-code/functions/monaco'));
  },
});
