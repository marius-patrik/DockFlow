import type {
  ExplorerApi,
  ExplorerHost,
  ExplorerMutationProcedure,
  ExplorerPreferences,
  ExplorerQueryProcedure,
} from './explorer-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): ExplorerQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['explorer-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Explorer host is not registered');
      },
    }),
    queryKey: () => ['explorer-host-unregistered'],
    queryFilter: () => ({ queryKey: ['explorer-host-unregistered'] }),
  } as ExplorerQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): ExplorerMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('Explorer host is not registered');
      },
    }),
  } as ExplorerMutationProcedure<Input, Output>;
}

function unregisteredHelper(name: string): never {
  throw new Error(`Explorer host is not registered (${name})`);
}

const unregisteredApi: ExplorerApi = {
  files: {
    list: unregisteredQuery(),
    read: unregisteredQuery(),
    search: unregisteredQuery(),
    create: unregisteredMutation(),
    rename: unregisteredMutation(),
    delete: unregisteredMutation(),
    trashRestore: unregisteredMutation(),
    copy: unregisteredMutation(),
    upload: unregisteredMutation(),
    replaceInFiles: unregisteredMutation(),
  },
  git: {
    status: unregisteredQuery(),
  },
  music: {
    library: unregisteredQuery(),
    importFromHost: unregisteredMutation(),
  },
  nodes: {
    trashList: unregisteredQuery(),
    restore: unregisteredMutation(),
    purge: unregisteredMutation(),
    purgeAll: unregisteredMutation(),
  },
};

/** Unregistered preferences helpers: identity/empty defaults keep the
 * tree readable (unsorted, unnested) before registration. */
const unregisteredPreferences: ExplorerPreferences = {
  incrementalName: (kind) => (kind === 'file' ? 'untitled' : 'new-folder'),
  keyboardNavMatch: () => -1,
  parseFileNestingPatterns: () => [],
  resolveIncrementalNaming: () => 'simple',
  resolveListKeyboardNavigation: () => 'simple',
  resolveTreeExpandMode: () => 'singleClick',
  resolveExplorerSortOrder: () => 'default',
  sortExplorerEntries: (entries) => [...entries],
  compactFolderChild: () => null,
  nestFileEntries: (entries) => entries.map((entry) => ({ entry, nested: [] })),
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const explorerHostState: { host: ExplorerHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useExplorerApi: () => unregisteredApi,
    useExplorerClient: () => ({
      files: {
        search: {
          query: async () => {
            throw new Error('Explorer host is not registered');
          },
        },
      },
    }),
    openPanel: () => unregisteredHelper('openPanel'),
    openSearchEditor: () => unregisteredHelper('openSearchEditor'),
    requestLineReveal: () => unregisteredHelper('requestLineReveal'),
    isMusicAudioPath: () => false,
    requestMusicPlayback: () => unregisteredHelper('requestMusicPlayback'),
    useOpenFile: () => () => unregisteredHelper('useOpenFile'),
    useActiveFilePath: () => null,
    useExplorerRevealRequest: () => null,
    useOpenFiles: () => [],
    useRecentFiles: () => [],
    preferences: unregisteredPreferences,
    monacoLanguageForPath: () => 'plaintext',
  },
};
