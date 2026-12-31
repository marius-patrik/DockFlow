import type {
  KeychainApi,
  KeychainClient,
  KeychainClientMutation,
  KeychainClientQuery,
  KeychainHost,
  KeychainMutationProcedure,
  KeychainQueryProcedure,
} from './keychain-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): KeychainQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['keychain-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Keychain host is not registered');
      },
    }),
    queryKey: () => ['keychain-host-unregistered'],
    queryFilter: () => ({ queryKey: ['keychain-host-unregistered'] }),
  } as KeychainQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): KeychainMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('Keychain host is not registered');
      },
    }),
  } as KeychainMutationProcedure<Input, Output>;
}

function unregisteredClientQuery<Input, Output>(): KeychainClientQuery<Input, Output> {
  return {
    query: async (): Promise<Output> => {
      throw new Error('Keychain host is not registered');
    },
  };
}

function unregisteredClientMutation<Input, Output>(): KeychainClientMutation<Input, Output> {
  return {
    mutate: async (): Promise<Output> => {
      throw new Error('Keychain host is not registered');
    },
  };
}

const unregisteredApi: KeychainApi = {
  keychain: {
    serviceKeys: {
      pathFilter: () => ({ queryKey: ['keychain-host-unregistered'] }),
      list: unregisteredQuery(),
      set: unregisteredMutation(),
      remove: unregisteredMutation(),
      scrobbleAuthStart: unregisteredMutation(),
      scrobbleAuthFinish: unregisteredMutation(),
      test: unregisteredMutation(),
    },
  },
};

const unregisteredClient: KeychainClient = {
  keychain: {
    vault: {
      get: unregisteredClientQuery(),
      create: unregisteredClientMutation(),
      updateWrapped: unregisteredClientMutation(),
      delete: unregisteredClientMutation(),
    },
    items: {
      list: unregisteredClientQuery(),
      create: unregisteredClientMutation(),
      update: unregisteredClientMutation(),
      restore: unregisteredClientMutation(),
      trash: unregisteredClientMutation(),
      deleteForever: unregisteredClientMutation(),
      bulkCreate: unregisteredClientMutation(),
      emptyTrash: unregisteredClientMutation(),
    },
    hibp: {
      range: unregisteredClientQuery(),
    },
    shares: {
      list: unregisteredClientQuery(),
      create: unregisteredClientMutation(),
      revoke: unregisteredClientMutation(),
      redeem: unregisteredClientMutation(),
    },
  },
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const keychainHostState: { host: KeychainHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useKeychainApi: () => unregisteredApi,
    useKeychainClient: () => unregisteredClient,
    sendBrowserCommand: async () => null,
    respondToCredentialsRequest: () => undefined,
    findBrowserFrameBySource: () => null,
    findBrowserFrameByIframe: () => null,
  },
};
