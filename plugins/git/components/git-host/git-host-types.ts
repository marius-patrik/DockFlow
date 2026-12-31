import type { ContextItem } from '@dockflow/lib/context-bus-core';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { editor } from 'monaco-editor';
import type { ComponentType, ReactNode } from 'react';
import type { RebaseAction } from '../../functions/git/build-rebase-todo';
import type { GitStatusEntry } from '../../functions/git-status/apply-optimistic-stage';

/** Signed-in user the Source Control gate needs. */
export interface GitSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/** Density of the unified Source Control surface (tab vs sidebar). */
export type GitDensity = 'compact' | 'comfortable';

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey / queryFilter keep the cache keys identical to the shell's
 * (git invalidation predicates match on them). Input/output shapes
 * are declared here from the git engine's answers; the client glue
 * asserts the real router outputs against them, so drift fails
 * typecheck at registration, never at runtime.
 */
export interface GitQueryProcedure<Input, Output> {
  queryOptions: (...args: Input extends void ? [] : [input: Input]) => UseQueryOptions<
    Output,
    Error,
    Output,
    readonly unknown[]
  > & {
    queryKey: readonly unknown[];
  };
  queryKey: (...args: Input extends void ? [] : [input?: Partial<Input>]) => readonly unknown[];
  queryFilter: (...args: Input extends void ? [] : [input?: Partial<Input>]) => {
    queryKey: readonly unknown[];
  };
}

/** One server mutation procedure, same registration contract as queries. */
export interface GitMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

/** git.status answer: branch state plus the three change lists. */
export interface GitStatus {
  isRepo: boolean;
  branch: string;
  upstream: string | null;
  ahead: number;
  behind: number;
  staged: GitStatusEntry[];
  unstaged: GitStatusEntry[];
  untracked: string[];
}

/** One git.log / branchCommits commit row. */
export interface GitCommit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string | null;
  parents: string[];
}

/** git.branches row. */
export interface GitBranch {
  name: string | null;
  remote: boolean;
  current: boolean;
}

/** integrations.githubBranchPullRequest pull request card. */
export interface GitPullRequest {
  number: number;
  title: string;
  url: string;
  draft: boolean;
  baseRef: string;
  reviewDecision: string;
  checks: { passing: number; failing: number; pending: number; failingNames: string[] };
  checkRuns: Array<{
    name: string;
    status: string;
    conclusion: string | null;
    url: string;
  }>;
}

type PathsInput = { paths: string[] };
type OutputAnswer = { output: string };

/**
 * Server API the Source Control panel syncs through: every git,
 * integrations, files and context procedure it calls, named as in
 * the router. The client registers the tRPC-backed implementation;
 * the plugin never imports the client, the auth client or the
 * router type (multipackage dependency direction).
 */
export interface GitApi {
  git: {
    status: GitQueryProcedure<void, GitStatus>;
    log: GitQueryProcedure<{ limit: number }, { commits: GitCommit[] }>;
    branches: GitQueryProcedure<void, { branches: GitBranch[] }>;
    remotes: GitQueryProcedure<void, { remotes: Array<{ name: string; url: string }> }>;
    branchCommits: GitQueryProcedure<
      { base: string },
      { commits: Array<{ message: string }>; filesChanged: number }
    >;
    hunks: GitQueryProcedure<
      { path: string; staged: boolean; ignoreWhitespace?: boolean | undefined },
      {
        hunks: Array<{
          index: number;
          header: string;
          additions: number;
          deletions: number;
          lines: string[];
        }>;
      }
    >;
    stashList: GitQueryProcedure<
      void,
      { stashes: Array<{ index: number; message: string; branch: string | null }> }
    >;
    diff: GitQueryProcedure<
      { path: string; staged: boolean; ignoreWhitespace?: boolean | undefined },
      { diff: string }
    >;
    show: GitQueryProcedure<{ path: string; ref: string }, { content: string }>;
    imageAt: GitQueryProcedure<{ path: string; ref: string }, { dataUrl: string | null }>;
    stage: GitMutationProcedure<PathsInput, unknown>;
    unstage: GitMutationProcedure<PathsInput, unknown>;
    discard: GitMutationProcedure<
      { paths: string[]; mode: 'staged' | 'untracked' | 'worktree' },
      { trashIds: string[] }
    >;
    amendCommit: GitMutationProcedure<{ message?: string | undefined } | undefined, unknown>;
    undoCommit: GitMutationProcedure<void, { subject: string }>;
    pull: GitMutationProcedure<void, OutputAnswer>;
    push: GitMutationProcedure<void, OutputAnswer>;
    fetch: GitMutationProcedure<void, OutputAnswer>;
    commit: GitMutationProcedure<{ message: string }, unknown>;
    checkout: GitMutationProcedure<{ branch: string }, unknown>;
    createBranch: GitMutationProcedure<{ name: string }, unknown>;
    deleteBranch: GitMutationProcedure<{ branch: string }, { branch: string }>;
    stashPush: GitMutationProcedure<
      { message?: string | undefined; includeUntracked?: boolean | undefined },
      OutputAnswer
    >;
    stashPop: GitMutationProcedure<{ index: number } | undefined, OutputAnswer>;
    stashApply: GitMutationProcedure<{ index: number }, OutputAnswer>;
    stashDrop: GitMutationProcedure<{ index: number }, OutputAnswer>;
    merge: GitMutationProcedure<{ branch: string }, { branch: string; output: string }>;
    interactiveRebase: GitMutationProcedure<
      { steps: Array<{ hash: string; action: RebaseAction; message?: string | undefined }> },
      unknown
    >;
    applyHunk: GitMutationProcedure<
      { path: string; staged: boolean; hunkIndex: number; action: 'accept' | 'unstage' | 'reject' },
      unknown
    >;
    /** Imperative push of one branch (create-PR push-first). */
    pushBranch: (input: { branch: string }) => Promise<unknown>;
  };
  integrations: {
    githubRepoMeta: GitQueryProcedure<
      { owner: string; repo: string },
      {
        unavailable: string | null;
        defaultBranch: string | null;
        labels: Array<{ name: string; color: string }>;
        collaborators: Array<{ login: string; avatarUrl: string }>;
      }
    >;
    githubBranchPullRequest: GitQueryProcedure<
      { owner: string; repo: string; branch: string },
      { unavailable: string | null; pullRequest: GitPullRequest | null }
    >;
    githubCreatePullRequest: GitMutationProcedure<
      {
        owner: string;
        repo: string;
        head: string;
        base: string;
        title: string;
        body: string;
        draft: boolean;
        labels: string[];
        reviewers: string[];
      },
      { number: number; url: string }
    >;
  };
  files: {
    read: GitQueryProcedure<{ path: string }, { content: string }>;
    list: GitQueryProcedure<{ path?: string | undefined } | undefined, unknown>;
    trashRestore: GitMutationProcedure<{ id: string; overwrite?: boolean | undefined }, unknown>;
  };
  context: {
    /** Capture a diff as context items for the agent composer. */
    capture: (
      input: { kind: 'diff'; staged: boolean } | { kind: 'branch-diff'; base: string },
    ) => Promise<{ items: ContextItem[] }>;
  };
}

/** Monaco options the diff editor renders with (shell-derived). */
export type GitMonacoOptions = editor.IStandaloneEditorConstructionOptions &
  editor.IDiffEditorConstructionOptions;

/**
 * The client shell's half of Source Control, registered by the
 * client before the panel loads (store/register-git-host): session,
 * the server API above, panel/file/browser navigation, the context
 * bus, Monaco theme/options, forge remote parsing, and the shell
 * components that stay client-owned (Hairline empty state, inline
 * AI assist, file-type icon). Every member has a signed-out /
 * local-only default, so the panel degrades before/without
 * registration (core boots with the plugin absent).
 */
export interface GitHost {
  useSession: () => { data: GitSession | null | undefined; isPending: boolean };
  useGitApi: () => GitApi;
  openPanel: (panelId: string) => void;
  openFile: (path: string) => void;
  openBrowserTab: (options: { url: string }) => void;
  makeContextItem: (
    partial: Omit<ContextItem, 'id' | 'capturedAt'> & { id?: string | undefined },
  ) => ContextItem;
  sendItemsToComposer: (
    items: ContextItem[],
    options?: {
      destination?: { kind: 'agent' | 'assistant' } | { kind: 'acp'; agentId?: string };
      message?: string;
    },
  ) => void;
  useMonacoTheme: () => string;
  useMonacoOptions: (overrides?: GitMonacoOptions) => GitMonacoOptions;
  parseGithubRemote: (url: string) => { owner: string; name: string } | null;
  pullRequestPrefill: (branch: string, commitSubjects: string[]) => { title: string; body: string };
  panelEmpty: ComponentType<{
    kind?: 'nothing-yet' | 'no-results' | 'all-done' | 'offline' | 'no-data' | undefined;
    title: string;
    description?: string | undefined;
    shortcutHint?: string | undefined;
    children?: ReactNode;
  }>;
  inlineAiAssist: ComponentType<{ value: string; onAccept: (next: string) => void }>;
  fileTypeIcon: ComponentType<{ name: string; className?: string | undefined }>;
}
