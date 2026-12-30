import type {
  CodeHost,
  CodeMutationProcedure,
  CodeQueryProcedure,
  CodeTrpc,
} from './code-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): CodeQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['code-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Code host is not registered');
      },
    }),
    queryKey: () => ['code-host-unregistered'],
    queryFilter: () => ({ queryKey: ['code-host-unregistered'] }),
  };
}

function unregisteredMutation<Input, Output>(): CodeMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('Code host is not registered');
      },
    }),
  };
}

const unregisteredTrpc: CodeTrpc = {
  files: {
    list: unregisteredQuery(),
    read: unregisteredQuery(),
    readOptional: unregisteredQuery(),
    write: unregisteredMutation(),
    search: unregisteredQuery(),
  },
  git: {
    status: unregisteredQuery(),
    blame: unregisteredQuery(),
  },
  lsp: {
    servers: unregisteredQuery(),
  },
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const codeHostState: { host: CodeHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useCodeApi: () => ({
      diagnosticsQueryKey: ['code-host-unregistered'],
      fetchDiagnostics: async () => {
        throw new Error('Code host not registered: server diagnostics API unavailable');
      },
    }),
    useTrpc: () => unregisteredTrpc,
    useClient: () => ({
      files: {
        search: {
          query: async () => {
            throw new Error('Code host is not registered');
          },
        },
      },
    }),
    openFileInEditor: () => {},
    useOpenFile: () => () => {},
    useRecentFiles: () => [],
    useDirtyFiles: () => ({}),
    setDirtyFile: () => {},
    useReadonlyFile: () => false,
    toggleReadonlyFile: () => null,
    editorPanelId: (path) => `editor:${path}`,
    openPanel: () => {},
    closePanelById: () => {},
    requestLineReveal: () => {},
    revealInExplorer: () => {},
    fileTypeIcon: () => null,
    folderTypeIcon: () => null,
  },
};
