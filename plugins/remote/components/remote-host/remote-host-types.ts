import type { HostInfo } from '@dockflow/lib/host-types';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { TailscaleStatus } from '../../functions/tailscale-types';
/** Signed-in user the Remote surfaces gate on. */
export interface RemoteSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * One server query procedure the Remote surfaces call through React
 * Query: the client registers the real tRPC procedure, whose
 * queryOptions / queryKey keep the cache keys identical to the
 * shell's. Input is the procedure's own options object; output
 * shapes are declared below for the fields the surfaces read, and
 * the client glue asserts every declared procedure name against the
 * real router, so drift fails typecheck at registration, never at
 * runtime.
 */
export interface RemoteQueryProcedure<Input, Output> {
  queryOptions: (
    input?: Input | undefined,
    options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>,
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]> & {
    queryKey: readonly unknown[];
  };
  queryKey: (input?: Partial<Input>) => readonly unknown[];
}

/** One server mutation procedure, same registration contract as queries. */
export interface RemoteMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input | void>,
  ) => UseMutationOptions<Output, Error, Input | void>;
}

/** Namespace invalidation filter (trpc.<namespace>.pathFilter()). */
export interface RemotePathFilter {
  pathFilter: () => { queryKey: readonly unknown[] };
}

/**
 * Procedure input: the server procedure's own options object, named
 * per procedure in the router; the client glue asserts each
 * procedure exists.
 */
export type RemoteInput = Record<string, unknown>;

/** admin.status answer: the caller's role and host access. */
export interface RemoteAdminStatus {
  isOwner: boolean;
  role: string;
  userId: string;
  hostAccess: boolean;
}

/** admin.users entry. */
export interface RemoteAdminUser {
  id: string;
  name: string;
  email: string;
  hostAccess: boolean;
  role: string;
}

/** hosts.list answer: Local plus the account's SSH hosts. */
export interface RemoteHostsList {
  hosts: HostInfo[];
  activeId: 'local' | number;
  nextCursor: string | null;
}

/** Imperative hosts.list client for keyset paging (fetchAllHostPages). */
export interface RemoteClient {
  hosts: {
    list: {
      query: (input: { limit: number; cursor?: string }) => Promise<RemoteHostsList>;
    };
  };
}

/** hosts.sshConfig / setSshConfig answer. */
export interface RemoteSshConfig {
  configText: string;
}

/** hosts.sshKeys entry: public half only, never the private key. */
export interface RemoteSshKey {
  name: string;
  publicKey: string | null;
}

/** hosts.sshKeys answer. */
export interface RemoteSshKeys {
  keys: RemoteSshKey[];
}

/** hosts.test answer. */
export interface RemoteHostTest {
  ok: boolean;
  latencyMs: number;
  output: string;
  error: string | null;
}

/** hosts.importSshConfig answer. */
export interface RemoteSshConfigImport {
  imported: number;
}

/** remote.tailscaleAccounts entry. */
export interface RemoteTailscaleAccount {
  id: string;
  tailnet: string;
  account: string;
  current: boolean;
}

/** remote.tailscaleAccounts answer. */
export interface RemoteTailscaleAccounts {
  ok: boolean;
  accounts: RemoteTailscaleAccount[];
  output: string;
}

/** Mutation answer whose fields the surfaces do not read. */
export type RemoteOk = Record<string, unknown>;

/** remote.tailscaleLoginUrl answer. */
export interface RemoteTailscaleLogin {
  authUrl: string | null;
}

/** remote.tailscalePing answer. */
export interface RemoteTailscalePing {
  output: string;
}

/** remote.tailscaleNetcheck answer. */
export interface RemoteTailscaleNetcheck {
  ok: boolean;
  report: {
    nearestDerp: string | null;
    udp: boolean | null;
    derpLatencyMs: { region: string; latencyMs: number }[];
    raw: string;
  };
}

/** remote.taildropReceive answer. */
export interface RemoteTaildropReceive {
  received: { name: string }[];
}

/** remote.tailscaleDnsStatus answer. */
export interface RemoteTailscaleDns {
  ok: boolean;
  dns: {
    magicDns: boolean | null;
    resolvers: string[];
    splitDns: { domain: string; resolvers: string[] }[];
    raw: string;
  };
}

/** remote.tailscaleLockStatus answer. */
export interface RemoteTailscaleLock {
  ok: boolean;
  lock: { enabled: boolean | null; needsSignature: boolean };
}

/** remote.tailscaleBugReport answer. */
export interface RemoteTailscaleBugReport {
  id: string | null;
  output: string;
}

/** remote.tailscaleUpdateCheck answer. */
export interface RemoteTailscaleUpdateCheck {
  updateAvailable: boolean | null;
  currentVersion: string | null;
  latestVersion: string | null;
  output: string;
}

/** remote.tailscaleUpdateApply answer. */
export interface RemoteTailscaleUpdateApply {
  version: string | null;
}

/** remote.tailscaleWhois answer. */
export interface RemoteTailscaleWhois {
  nodeName: string | null;
  user: string | null;
  os: string | null;
  addresses: string[];
}

/** Declared admin/hosts/remote outputs, asserted against the real
 * router at registration (client store/register-remote-host). */
export interface RemoteOutputs {
  admin: {
    status: RemoteAdminStatus;
    users: RemoteAdminUser[];
    setHostAccess: RemoteOk;
    setRole: RemoteOk;
  };
  hosts: {
    list: RemoteHostsList;
    sshConfig: RemoteSshConfig;
    sshKeys: RemoteSshKeys;
    setActive: RemoteOk;
    create: HostInfo;
    delete: RemoteOk;
    test: RemoteHostTest;
    setSshConfig: RemoteSshConfig;
    importSshConfig: RemoteSshConfigImport;
    generateSshKey: RemoteOk;
    deleteSshKey: RemoteOk;
    setCredential: RemoteOk;
  };
  remote: {
    tailscaleStatus: TailscaleStatus;
    tailscaleAccounts: RemoteTailscaleAccounts;
    tailscaleInstall: RemoteOk;
    tailscaleLoginUrl: RemoteTailscaleLogin;
    tailscaleUp: RemoteOk;
    tailscaleDown: RemoteOk;
    tailscaleLogout: RemoteOk;
    tailscaleServe: RemoteOk;
    tailscaleFunnel: RemoteOk;
    tailscalePing: RemoteTailscalePing;
    tailscaleSetExitNode: RemoteOk;
    tailscalePrefs: RemoteOk;
    peerToSshHost: RemoteOk;
    tailscaleNetcheck: RemoteTailscaleNetcheck;
    taildropReceive: RemoteTaildropReceive;
    taildropSend: RemoteOk;
    tailscaleSetRoutes: RemoteOk;
    tailscaleAdvertiseExitNode: RemoteOk;
    tailscaleDnsStatus: RemoteTailscaleDns;
    tailscaleServeMapping: RemoteOk;
    tailscaleSwitchAccount: RemoteOk;
    tailscaleLockStatus: RemoteTailscaleLock;
    tailscaleBugReport: RemoteTailscaleBugReport;
    tailscaleUpdateCheck: RemoteTailscaleUpdateCheck;
    tailscaleUpdateApply: RemoteTailscaleUpdateApply;
    tailscaleWhois: RemoteTailscaleWhois;
  };
}

type Query<Output> = RemoteQueryProcedure<RemoteInput, Output>;
type Mutation<Output> = RemoteMutationProcedure<RemoteInput, Output>;

/**
 * The typed admin/hosts/remote tRPC surface the Remote surfaces call
 * through React Query (7 queries, 35 mutations): admin status/users
 * + setHostAccess/setRole; hosts list/sshConfig/sshKeys +
 * setActive/create/delete/test/setSshConfig/importSshConfig/
 * generateSshKey/deleteSshKey/setCredential; remote
 * tailscaleStatus/tailscaleAccounts + the 24 tailscale/taildrop/
 * peer mutations. hosts and remote also carry their namespace
 * pathFilter for invalidation.
 */
export interface RemoteApi {
  admin: {
    status: Query<RemoteOutputs['admin']['status']>;
    users: Query<RemoteOutputs['admin']['users']>;
    setHostAccess: Mutation<RemoteOutputs['admin']['setHostAccess']>;
    setRole: Mutation<RemoteOutputs['admin']['setRole']>;
  };
  hosts: RemotePathFilter & {
    list: Query<RemoteOutputs['hosts']['list']>;
    sshConfig: Query<RemoteOutputs['hosts']['sshConfig']>;
    sshKeys: Query<RemoteOutputs['hosts']['sshKeys']>;
    setActive: RemoteMutationProcedure<
      { hostId: 'local' | number },
      RemoteOutputs['hosts']['setActive']
    >;
    create: Mutation<RemoteOutputs['hosts']['create']>;
    delete: Mutation<RemoteOutputs['hosts']['delete']>;
    test: Mutation<RemoteOutputs['hosts']['test']>;
    setSshConfig: Mutation<RemoteOutputs['hosts']['setSshConfig']>;
    importSshConfig: Mutation<RemoteOutputs['hosts']['importSshConfig']>;
    generateSshKey: Mutation<RemoteOutputs['hosts']['generateSshKey']>;
    deleteSshKey: Mutation<RemoteOutputs['hosts']['deleteSshKey']>;
    setCredential: Mutation<RemoteOutputs['hosts']['setCredential']>;
  };
  remote: RemotePathFilter & {
    tailscaleStatus: Query<RemoteOutputs['remote']['tailscaleStatus']>;
    tailscaleAccounts: Query<RemoteOutputs['remote']['tailscaleAccounts']>;
    tailscaleInstall: Mutation<RemoteOutputs['remote']['tailscaleInstall']>;
    tailscaleLoginUrl: Mutation<RemoteOutputs['remote']['tailscaleLoginUrl']>;
    tailscaleUp: Mutation<RemoteOutputs['remote']['tailscaleUp']>;
    tailscaleDown: Mutation<RemoteOutputs['remote']['tailscaleDown']>;
    tailscaleLogout: Mutation<RemoteOutputs['remote']['tailscaleLogout']>;
    tailscaleServe: Mutation<RemoteOutputs['remote']['tailscaleServe']>;
    tailscaleFunnel: Mutation<RemoteOutputs['remote']['tailscaleFunnel']>;
    tailscalePing: Mutation<RemoteOutputs['remote']['tailscalePing']>;
    tailscaleSetExitNode: Mutation<RemoteOutputs['remote']['tailscaleSetExitNode']>;
    tailscalePrefs: Mutation<RemoteOutputs['remote']['tailscalePrefs']>;
    peerToSshHost: Mutation<RemoteOutputs['remote']['peerToSshHost']>;
    tailscaleNetcheck: Mutation<RemoteOutputs['remote']['tailscaleNetcheck']>;
    taildropReceive: Mutation<RemoteOutputs['remote']['taildropReceive']>;
    taildropSend: Mutation<RemoteOutputs['remote']['taildropSend']>;
    tailscaleSetRoutes: Mutation<RemoteOutputs['remote']['tailscaleSetRoutes']>;
    tailscaleAdvertiseExitNode: Mutation<RemoteOutputs['remote']['tailscaleAdvertiseExitNode']>;
    tailscaleDnsStatus: Mutation<RemoteOutputs['remote']['tailscaleDnsStatus']>;
    tailscaleServeMapping: Mutation<RemoteOutputs['remote']['tailscaleServeMapping']>;
    tailscaleSwitchAccount: Mutation<RemoteOutputs['remote']['tailscaleSwitchAccount']>;
    tailscaleLockStatus: Mutation<RemoteOutputs['remote']['tailscaleLockStatus']>;
    tailscaleBugReport: Mutation<RemoteOutputs['remote']['tailscaleBugReport']>;
    tailscaleUpdateCheck: Mutation<RemoteOutputs['remote']['tailscaleUpdateCheck']>;
    tailscaleUpdateApply: Mutation<RemoteOutputs['remote']['tailscaleUpdateApply']>;
    tailscaleWhois: Mutation<RemoteOutputs['remote']['tailscaleWhois']>;
  };
}

/** Keychain vault item the host form / connect-shell reads: record
 * metadata plus the decrypted payload while unlocked. */
export interface RemoteVaultItem {
  record: { id: string; type: string; title: string };
  payload: unknown;
}

/** The slice of plugin-keychain's vault store the Remote panel
 * reads, injected by the client glue (never a plugin->plugin edge).
 * Per-user SSH identity and keychain credentials stay exactly as
 * the keychain plugin owns them; this is a read-only selector. */
export interface RemoteVaultState {
  items: RemoteVaultItem[];
  status: string;
}

/**
 * The shell's half of the Remote surfaces, registered before they
 * load (client store/register-remote-host): session, the typed
 * admin/hosts/remote tRPC surface above, the layout opener, the
 * app-store shell placement (host-switcher placed in a visible
 * region, so the account-menu copy hides) and auth-dialog setter,
 * and plugin-keychain's useVaultStore injected. Shell components
 * (FormErrorSummary, NumericInput, PanelStates, Tip, ui
 * button/dialog/dropdown-menu/input/select/switch/textarea/toast)
 * and shell functions (account mirror, caught-error, confirm, form
 * errors, host-types, settings, shell-layout, toolbar,
 * validate-host-draft) live in @dockflow/lib and are imported
 * directly. Every member has a signed-out / local-only default, so
 * the surfaces degrade before/without registration (core boots
 * with the plugin absent); unregistered procedures and helpers
 * error typed.
 */
/** Imperative client half: hosts.list paging for fetchAllHostPages. */
export interface RemoteClient {
  hosts: {
    list: {
      query: (input: { limit: number; cursor?: string }) => Promise<RemoteHostsList>;
    };
  };
}

export interface RemoteHost {
  useSession: () => { data: RemoteSession | null | undefined; isPending: boolean };
  useRemoteApi: () => RemoteApi;
  useClient: () => RemoteClient;
  openPanel: (id: string) => void;
  useHostSwitcherPlaced: () => boolean;
  setAuthDialogOpen: (open: boolean) => void;
  useVaultStore: <Selected>(selector: (state: RemoteVaultState) => Selected) => Selected;
}
