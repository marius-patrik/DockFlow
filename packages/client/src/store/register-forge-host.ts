import { Markdown } from '@dockflow/plugin-agent/components/agent/markdown';
import { openBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine';
import { registerMonacoClipboard } from '@dockflow/plugin-code/functions/register-monaco-clipboard';
import { useMonacoOptions } from '@dockflow/plugin-code/functions/use-monaco-options';
import { useMonacoTheme } from '@dockflow/plugin-code/functions/use-monaco-theme';
import { BrandIcon } from '@dockflow/plugin-explorer/components/file-icons';
import type {
  ForgeApi,
  ForgeMutationProcedure,
  ForgeQueryProcedure,
} from '@dockflow/plugin-forge/components/forge-host/forge-host-types';
import { registerForgeHost } from '@dockflow/plugin-forge/components/forge-host/register-forge-host';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { makeContextItem } from '@/lib/context-bus';
import { openPanel } from '@/lib/layout';
import type { PanelId } from '@/lib/layout/panel-ids';
import { type RouterInputs, type RouterOutputs, useTRPC } from '@/lib/trpc';
import { PanelEmpty } from '../components/panel-empty';
import { sendItemsToComposer } from '../lib/send-items-to-composer';
import { useAppStore } from './app-store';
import './register-agent-host';
import './register-shell-host';

/**
 * Register the client shell as the Forge plugin's host (session, tRPC
 * integrations/githubAuth/repos API, navigation, context bus, Monaco,
 * active-repo store slice, shell components): the Repository panel
 * lives in @dockflow/plugin-forge and imports @dockflow/lib directly,
 * never the client. Imported by the panel registry, sidebar and
 * auth/shell loaders before the plugin module, so registration
 * happens before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/pathFilter keep the shell's cache
 * keys. The compile-time checks assert every declared plugin shape
 * against the real router: outputs must extend the declared shape
 * and declared inputs must be accepted by the procedure, so router
 * drift fails typecheck here instead of at runtime.
 */
type ProcedureCheck<Declared, ActualInput, ActualOutput> =
  Declared extends ForgeQueryProcedure<infer Input, infer Output>
    ? ActualOutput extends Output
      ? Input extends ActualInput
        ? true
        : never
      : never
    : Declared extends ForgeMutationProcedure<infer Input, infer Output>
      ? ActualOutput extends Output
        ? Input extends ActualInput
          ? true
          : never
        : never
      : never;

type NamespaceChecks<Declared, Inputs, Outputs> = {
  [K in keyof Declared]: K extends keyof Inputs & keyof Outputs
    ? ProcedureCheck<Declared[K], Inputs[K], Outputs[K]>
    : true;
};

type AllTrue<T> = T extends Record<string, true> ? true : never;

const forgeApiChecks: [
  AllTrue<
    NamespaceChecks<
      ForgeApi['integrations'],
      RouterInputs['integrations'],
      RouterOutputs['integrations']
    >
  >,
  AllTrue<
    NamespaceChecks<ForgeApi['githubAuth'], RouterInputs['githubAuth'], RouterOutputs['githubAuth']>
  >,
  AllTrue<NamespaceChecks<ForgeApi['repos'], RouterInputs['repos'], RouterOutputs['repos']>>,
] = [true, true, true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void forgeApiChecks;

registerForgeHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useForgeApi: () => {
    const trpc = useTRPC();
    return useMemo<ForgeApi>(
      () =>
        ({
          integrations: trpc.integrations,
          githubAuth: trpc.githubAuth,
          repos: trpc.repos,
          git: trpc.git,
          files: trpc.files,
        }) as unknown as ForgeApi,
      [trpc],
    );
  },
  openPanel: (panelId) => openPanel(panelId as PanelId),
  openBrowserTab,
  makeContextItem,
  sendItemsToComposer,
  useMonacoTheme,
  useMonacoOptions,
  registerMonacoClipboard,
  useForgeStore: () => {
    const activeRepo = useAppStore((state) => state.activeRepo);
    const setActiveRepo = useAppStore((state) => state.setActiveRepo);
    const requestGithubRepo = useAppStore((state) => state.requestGithubRepo);
    const githubRepoRequest = useAppStore((state) => state.githubRepoRequest);
    return { activeRepo, setActiveRepo, requestGithubRepo, githubRepoRequest };
  },
  getActiveRepo: () => useAppStore.getState().activeRepo,
  panelEmpty: PanelEmpty,
  markdown: Markdown,
  brandIcon: BrandIcon,
});
