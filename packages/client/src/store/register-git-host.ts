import { openBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine';
import { useMonacoOptions } from '@dockflow/plugin-code/functions/use-monaco-options';
import { useMonacoTheme } from '@dockflow/plugin-code/functions/use-monaco-theme';
import { FileTypeIcon } from '@dockflow/plugin-explorer/components/file-icons';
import type {
  GitApi,
  GitMutationProcedure,
  GitQueryProcedure,
} from '@dockflow/plugin-git/components/git-host/git-host-types';
import { registerGitHost } from '@dockflow/plugin-git/components/git-host/register-git-host';
import { useMemo } from 'react';
import { InlineAiAssist } from '@/components/InlineAiAssist';
import { useSession } from '@/lib/auth-client';
import { makeContextItem } from '@/lib/context-bus';
import { openPanel } from '@/lib/layout';
import type { PanelId } from '@/lib/layout/panel-ids';
import { type RouterInputs, type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import { PanelEmpty } from '../components/panel-empty';
import { parseGithubRemote } from '../lib/parse-github-remote';
import { pullRequestPrefill } from '../lib/pull-request-prefill';
import { sendItemsToComposer } from '../lib/send-items-to-composer';
import { useAppStore } from './app-store';
import './register-shell-host';

/**
 * Register the client shell as the Git plugin's host (session, tRPC
 * git/integrations/files/context API, navigation, context bus,
 * Monaco, forge parsing, shell components): the Source Control
 * panel lives in @dockflow/plugin-git and imports @dockflow/lib
 * directly, never the client. Imported by the panel registry and
 * sidebar loaders before the plugin module, so registration happens
 * before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/queryKey keep the shell's cache
 * keys. The compile-time checks assert every declared plugin shape
 * against the real router: outputs must extend the declared shape
 * and declared inputs must be accepted by the procedure, so router
 * drift fails typecheck here instead of at runtime.
 */
type OutputCheck<Actual, Declared> = Actual extends Declared ? true : never;
type InputCheck<Declared, Actual> = Declared extends Actual ? true : never;

type Git = RouterOutputs['git'];
type GitIn = RouterInputs['git'];
type DeclaredGit = GitApi['git'];
type QueryOut<P> = P extends GitQueryProcedure<unknown, infer O> ? O : never;
type QueryIn<P> = P extends GitQueryProcedure<infer I, unknown> ? I : never;
type MutationOut<P> = P extends GitMutationProcedure<unknown, infer O> ? O : never;
type MutationIn<P> = P extends GitMutationProcedure<infer I, unknown> ? I : never;

const outputChecks: [
  OutputCheck<Git['status'], QueryOut<DeclaredGit['status']>>,
  OutputCheck<Git['log'], QueryOut<DeclaredGit['log']>>,
  OutputCheck<Git['branches'], QueryOut<DeclaredGit['branches']>>,
  OutputCheck<Git['remotes'], QueryOut<DeclaredGit['remotes']>>,
  OutputCheck<Git['branchCommits'], QueryOut<DeclaredGit['branchCommits']>>,
  OutputCheck<Git['hunks'], QueryOut<DeclaredGit['hunks']>>,
  OutputCheck<Git['stashList'], QueryOut<DeclaredGit['stashList']>>,
  OutputCheck<Git['diff'], QueryOut<DeclaredGit['diff']>>,
  OutputCheck<Git['show'], QueryOut<DeclaredGit['show']>>,
  OutputCheck<Git['imageAt'], QueryOut<DeclaredGit['imageAt']>>,
  OutputCheck<Git['discard'], MutationOut<DeclaredGit['discard']>>,
  OutputCheck<Git['undoCommit'], MutationOut<DeclaredGit['undoCommit']>>,
  OutputCheck<Git['pull'], MutationOut<DeclaredGit['pull']>>,
  OutputCheck<Git['push'], MutationOut<DeclaredGit['push']>>,
  OutputCheck<Git['fetch'], MutationOut<DeclaredGit['fetch']>>,
  OutputCheck<Git['deleteBranch'], MutationOut<DeclaredGit['deleteBranch']>>,
  OutputCheck<Git['stashPush'], MutationOut<DeclaredGit['stashPush']>>,
  OutputCheck<Git['stashPop'], MutationOut<DeclaredGit['stashPop']>>,
  OutputCheck<Git['stashApply'], MutationOut<DeclaredGit['stashApply']>>,
  OutputCheck<Git['stashDrop'], MutationOut<DeclaredGit['stashDrop']>>,
  OutputCheck<Git['merge'], MutationOut<DeclaredGit['merge']>>,
  OutputCheck<
    RouterOutputs['integrations']['githubRepoMeta'],
    QueryOut<GitApi['integrations']['githubRepoMeta']>
  >,
  OutputCheck<
    RouterOutputs['integrations']['githubBranchPullRequest'],
    QueryOut<GitApi['integrations']['githubBranchPullRequest']>
  >,
  OutputCheck<
    RouterOutputs['integrations']['githubCreatePullRequest'],
    MutationOut<GitApi['integrations']['githubCreatePullRequest']>
  >,
  OutputCheck<RouterOutputs['files']['read'], QueryOut<GitApi['files']['read']>>,
  OutputCheck<
    RouterOutputs['context']['capture'],
    Awaited<ReturnType<GitApi['context']['capture']>>
  >,
] = Array.from({ length: 26 }, () => true) as never;

const inputChecks: [
  InputCheck<QueryIn<DeclaredGit['log']>, GitIn['log']>,
  InputCheck<QueryIn<DeclaredGit['branchCommits']>, GitIn['branchCommits']>,
  InputCheck<QueryIn<DeclaredGit['hunks']>, GitIn['hunks']>,
  InputCheck<QueryIn<DeclaredGit['diff']>, GitIn['diff']>,
  InputCheck<QueryIn<DeclaredGit['show']>, GitIn['show']>,
  InputCheck<QueryIn<DeclaredGit['imageAt']>, GitIn['imageAt']>,
  InputCheck<MutationIn<DeclaredGit['stage']>, GitIn['stage']>,
  InputCheck<MutationIn<DeclaredGit['unstage']>, GitIn['unstage']>,
  InputCheck<MutationIn<DeclaredGit['discard']>, GitIn['discard']>,
  InputCheck<MutationIn<DeclaredGit['amendCommit']>, GitIn['amendCommit']>,
  InputCheck<MutationIn<DeclaredGit['commit']>, GitIn['commit']>,
  InputCheck<MutationIn<DeclaredGit['checkout']>, GitIn['checkout']>,
  InputCheck<MutationIn<DeclaredGit['createBranch']>, GitIn['createBranch']>,
  InputCheck<MutationIn<DeclaredGit['deleteBranch']>, GitIn['deleteBranch']>,
  InputCheck<MutationIn<DeclaredGit['stashPush']>, GitIn['stashPush']>,
  InputCheck<MutationIn<DeclaredGit['stashPop']>, GitIn['stashPop']>,
  InputCheck<MutationIn<DeclaredGit['stashApply']>, GitIn['stashApply']>,
  InputCheck<MutationIn<DeclaredGit['stashDrop']>, GitIn['stashDrop']>,
  InputCheck<MutationIn<DeclaredGit['merge']>, GitIn['merge']>,
  InputCheck<MutationIn<DeclaredGit['interactiveRebase']>, GitIn['interactiveRebase']>,
  InputCheck<MutationIn<DeclaredGit['applyHunk']>, GitIn['applyHunk']>,
  InputCheck<
    QueryIn<GitApi['integrations']['githubRepoMeta']>,
    RouterInputs['integrations']['githubRepoMeta']
  >,
  InputCheck<
    QueryIn<GitApi['integrations']['githubBranchPullRequest']>,
    RouterInputs['integrations']['githubBranchPullRequest']
  >,
  InputCheck<
    MutationIn<GitApi['integrations']['githubCreatePullRequest']>,
    RouterInputs['integrations']['githubCreatePullRequest']
  >,
  InputCheck<QueryIn<GitApi['files']['read']>, RouterInputs['files']['read']>,
  InputCheck<MutationIn<GitApi['files']['trashRestore']>, RouterInputs['files']['trashRestore']>,
  InputCheck<Parameters<DeclaredGit['pushBranch']>[0], GitIn['pushBranch']>,
  InputCheck<Parameters<GitApi['context']['capture']>[0], RouterInputs['context']['capture']>,
] = Array.from({ length: 28 }, () => true) as never;

// Referenced so the checks above are never tree-shaken out of typecheck.
void outputChecks;
void inputChecks;

function query<I, O>(procedure: unknown): GitQueryProcedure<I, O> {
  return procedure as GitQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): GitMutationProcedure<I, O> {
  return procedure as GitMutationProcedure<I, O>;
}

registerGitHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useGitApi: () => {
    const trpc = useTRPC();
    const client = useTRPCClient();
    return useMemo<GitApi>(
      () => ({
        git: {
          status: query(trpc.git.status),
          log: query(trpc.git.log),
          branches: query(trpc.git.branches),
          remotes: query(trpc.git.remotes),
          branchCommits: query(trpc.git.branchCommits),
          hunks: query(trpc.git.hunks),
          stashList: query(trpc.git.stashList),
          diff: query(trpc.git.diff),
          show: query(trpc.git.show),
          imageAt: query(trpc.git.imageAt),
          stage: mutation(trpc.git.stage),
          unstage: mutation(trpc.git.unstage),
          discard: mutation(trpc.git.discard),
          amendCommit: mutation(trpc.git.amendCommit),
          undoCommit: mutation(trpc.git.undoCommit),
          pull: mutation(trpc.git.pull),
          push: mutation(trpc.git.push),
          fetch: mutation(trpc.git.fetch),
          commit: mutation(trpc.git.commit),
          checkout: mutation(trpc.git.checkout),
          createBranch: mutation(trpc.git.createBranch),
          deleteBranch: mutation(trpc.git.deleteBranch),
          stashPush: mutation(trpc.git.stashPush),
          stashPop: mutation(trpc.git.stashPop),
          stashApply: mutation(trpc.git.stashApply),
          stashDrop: mutation(trpc.git.stashDrop),
          merge: mutation(trpc.git.merge),
          interactiveRebase: mutation(trpc.git.interactiveRebase),
          applyHunk: mutation(trpc.git.applyHunk),
          pushBranch: (input) => client.git.pushBranch.mutate(input),
        },
        integrations: {
          githubRepoMeta: query(trpc.integrations.githubRepoMeta),
          githubBranchPullRequest: query(trpc.integrations.githubBranchPullRequest),
          githubCreatePullRequest: mutation(trpc.integrations.githubCreatePullRequest),
        },
        files: {
          read: query(trpc.files.read),
          list: query(trpc.files.list),
          trashRestore: mutation(trpc.files.trashRestore),
        },
        context: {
          capture: (input) => client.context.capture.mutate(input),
        },
      }),
      [trpc, client],
    );
  },
  openPanel: (panelId) => openPanel(panelId as PanelId),
  openFile: (path) => useAppStore.getState().openFile(path),
  openBrowserTab,
  makeContextItem,
  sendItemsToComposer,
  useMonacoTheme,
  useMonacoOptions,
  parseGithubRemote,
  pullRequestPrefill,
  panelEmpty: PanelEmpty,
  inlineAiAssist: InlineAiAssist,
  fileTypeIcon: FileTypeIcon,
});
