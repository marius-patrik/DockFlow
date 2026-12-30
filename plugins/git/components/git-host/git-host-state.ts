import type { GitApi, GitHost, GitMutationProcedure, GitQueryProcedure } from './git-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): GitQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['git-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Source Control host is not registered');
      },
    }),
    queryKey: () => ['git-host-unregistered'],
    queryFilter: () => ({ queryKey: ['git-host-unregistered'] }),
  } as GitQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): GitMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('Source Control host is not registered');
      },
    }),
  } as GitMutationProcedure<Input, Output>;
}

const unregisteredApi: GitApi = {
  git: {
    status: unregisteredQuery(),
    log: unregisteredQuery(),
    branches: unregisteredQuery(),
    remotes: unregisteredQuery(),
    branchCommits: unregisteredQuery(),
    hunks: unregisteredQuery(),
    stashList: unregisteredQuery(),
    diff: unregisteredQuery(),
    show: unregisteredQuery(),
    imageAt: unregisteredQuery(),
    stage: unregisteredMutation(),
    unstage: unregisteredMutation(),
    discard: unregisteredMutation(),
    amendCommit: unregisteredMutation(),
    undoCommit: unregisteredMutation(),
    pull: unregisteredMutation(),
    push: unregisteredMutation(),
    fetch: unregisteredMutation(),
    commit: unregisteredMutation(),
    checkout: unregisteredMutation(),
    createBranch: unregisteredMutation(),
    deleteBranch: unregisteredMutation(),
    stashPush: unregisteredMutation(),
    stashPop: unregisteredMutation(),
    stashApply: unregisteredMutation(),
    stashDrop: unregisteredMutation(),
    merge: unregisteredMutation(),
    interactiveRebase: unregisteredMutation(),
    applyHunk: unregisteredMutation(),
    pushBranch: async () => {
      throw new Error('Source Control host is not registered');
    },
  },
  integrations: {
    githubRepoMeta: unregisteredQuery(),
    githubBranchPullRequest: unregisteredQuery(),
    githubCreatePullRequest: unregisteredMutation(),
  },
  files: {
    read: unregisteredQuery(),
    list: unregisteredQuery(),
    trashRestore: unregisteredMutation(),
  },
  context: {
    capture: async () => ({ items: [] }),
  },
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const gitHostState: { host: GitHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useGitApi: () => unregisteredApi,
    openPanel: () => undefined,
    openFile: () => undefined,
    openBrowserTab: () => undefined,
    makeContextItem: (partial) => ({
      ...partial,
      id: partial.id ?? 'git-host-unregistered',
      capturedAt: new Date(0).toISOString(),
    }),
    sendItemsToComposer: () => undefined,
    useMonacoTheme: () => 'vs-dark',
    useMonacoOptions: (overrides) => overrides ?? {},
    parseGithubRemote: () => null,
    pullRequestPrefill: (branch) => ({ title: branch, body: '' }),
    panelEmpty: () => null,
    inlineAiAssist: () => null,
    fileTypeIcon: () => null,
  },
};
