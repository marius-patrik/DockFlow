import type {
  RemoteApi,
  RemoteHost,
  RemoteMutationProcedure,
  RemoteQueryProcedure,
} from './remote-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): RemoteQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['remote-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Remote host is not registered');
      },
    }),
    queryKey: () => ['remote-host-unregistered'],
  } as RemoteQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): RemoteMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('Remote host is not registered');
      },
    }),
  } as RemoteMutationProcedure<Input, Output>;
}

function unregisteredHelper(name: string): never {
  throw new Error(`Remote host is not registered (${name})`);
}

const unregisteredPathFilter = () => ({ queryKey: ['remote-host-unregistered'] });

const unregisteredApi: RemoteApi = {
  admin: {
    status: unregisteredQuery(),
    users: unregisteredQuery(),
    setHostAccess: unregisteredMutation(),
    setRole: unregisteredMutation(),
  },
  hosts: {
    pathFilter: unregisteredPathFilter,
    list: unregisteredQuery(),
    sshConfig: unregisteredQuery(),
    sshKeys: unregisteredQuery(),
    setActive: unregisteredMutation(),
    create: unregisteredMutation(),
    delete: unregisteredMutation(),
    test: unregisteredMutation(),
    setSshConfig: unregisteredMutation(),
    importSshConfig: unregisteredMutation(),
    generateSshKey: unregisteredMutation(),
    deleteSshKey: unregisteredMutation(),
    setCredential: unregisteredMutation(),
  },
  remote: {
    pathFilter: unregisteredPathFilter,
    tailscaleStatus: unregisteredQuery(),
    tailscaleAccounts: unregisteredQuery(),
    tailscaleInstall: unregisteredMutation(),
    tailscaleLoginUrl: unregisteredMutation(),
    tailscaleUp: unregisteredMutation(),
    tailscaleDown: unregisteredMutation(),
    tailscaleLogout: unregisteredMutation(),
    tailscaleServe: unregisteredMutation(),
    tailscaleFunnel: unregisteredMutation(),
    tailscalePing: unregisteredMutation(),
    tailscaleSetExitNode: unregisteredMutation(),
    tailscalePrefs: unregisteredMutation(),
    peerToSshHost: unregisteredMutation(),
    tailscaleNetcheck: unregisteredMutation(),
    taildropReceive: unregisteredMutation(),
    taildropSend: unregisteredMutation(),
    tailscaleSetRoutes: unregisteredMutation(),
    tailscaleAdvertiseExitNode: unregisteredMutation(),
    tailscaleDnsStatus: unregisteredMutation(),
    tailscaleServeMapping: unregisteredMutation(),
    tailscaleSwitchAccount: unregisteredMutation(),
    tailscaleLockStatus: unregisteredMutation(),
    tailscaleBugReport: unregisteredMutation(),
    tailscaleUpdateCheck: unregisteredMutation(),
    tailscaleUpdateApply: unregisteredMutation(),
    tailscaleWhois: unregisteredMutation(),
  },
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const remoteHostState: { host: RemoteHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useRemoteApi: () => unregisteredApi,
    useClient: () => ({
      hosts: { list: { query: async () => unregisteredHelper('hosts.list') } },
    }),
    openPanel: () => unregisteredHelper('openPanel'),
    useHostSwitcherPlaced: () => false,
    setAuthDialogOpen: () => unregisteredHelper('setAuthDialogOpen'),
    useVaultStore: (selector) => selector({ items: [], status: 'unknown' }),
  },
};
