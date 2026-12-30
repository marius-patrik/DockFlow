import type {
  BrowserApi,
  BrowserHost,
  BrowserMutationProcedure,
  BrowserQueryProcedure,
} from './browser-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Output>(): BrowserQueryProcedure<Output> {
  return {
    query: async (): Promise<Output> => {
      throw new Error('Browser host is not registered');
    },
  };
}

function unregisteredMutation<Output>(): BrowserMutationProcedure<Output> {
  return {
    mutate: async (): Promise<Output> => {
      throw new Error('Browser host is not registered');
    },
  };
}

function unregisteredHelper(name: string): never {
  throw new Error(`Browser host is not registered (${name})`);
}

const unregisteredApi: BrowserApi = {
  history: {
    list: unregisteredQuery(),
    add: unregisteredMutation(),
    remove: unregisteredMutation(),
    clear: unregisteredMutation(),
  },
  bookmarks: {
    list: unregisteredQuery(),
    add: unregisteredMutation(),
    update: unregisteredMutation(),
    remove: unregisteredMutation(),
  },
  downloads: {
    list: unregisteredQuery(),
    create: unregisteredMutation(),
    remove: unregisteredMutation(),
  },
  session: {
    get: unregisteredQuery(),
    save: unregisteredMutation(),
  },
  clearData: unregisteredMutation(),
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const browserHostState: { host: BrowserHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useBrowserApi: () => unregisteredApi,
    openDocumentFile: () => unregisteredHelper('openDocumentFile'),
    openFileInEditor: () => unregisteredHelper('openFileInEditor'),
    openPanel: () => unregisteredHelper('openPanel'),
    setSelectedFile: () => unregisteredHelper('setSelectedFile'),
    isDocumentPath: () => unregisteredHelper('isDocumentPath'),
  },
};
