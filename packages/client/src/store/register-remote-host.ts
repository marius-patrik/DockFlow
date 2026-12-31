import { isShellElementVisible } from '@dockflow/lib/shell-layout';
import { useVaultStore } from '@dockflow/plugin-keychain/functions/keychain-vault/use-vault-store';
import { registerRemoteHost } from '@dockflow/plugin-remote/components/remote-host/register-remote-host';
import type {
  RemoteApi,
  RemoteMutationProcedure,
  RemoteOutputs,
  RemoteQueryProcedure,
  RemoteVaultState,
} from '@dockflow/plugin-remote/components/remote-host/remote-host-types';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { openPanel, type PanelId } from '@/lib/layout';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import './register-shell-host';

/**
 * Register the client shell as the remote plugin's host (session,
 * typed admin/hosts/remote tRPC surface, layout opener, app-store
 * shell placement + auth-dialog setter, injected plugin-keychain
 * useVaultStore): the Remote panel, host switcher, remote-server
 * switcher, SSH identity settings and host-access admin live in
 * @dockflow/plugin-remote and import @dockflow/lib directly, never
 * the client or another plugin. Imported by the panel registry,
 * the shell-element/account-menu surfaces and the App/preferences
 * loaders before the plugin module, so registration happens before
 * it renders. Live Tailscale auth stays a human action on the
 * serving host; nothing here flips a host or reads a secret, and
 * per-user SSH identity stays server-side per account.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/queryKey/pathFilter keep the
 * shell's cache keys. The compile-time checks assert every
 * declared procedure name against the real router's
 * admin/hosts/remote namespaces, so router drift fails typecheck
 * here instead of at runtime. Answers are the router's own shapes;
 * the plugin declares the fields it reads, so the adapters cast
 * each procedure once.
 */
type NamesCheck<Declared, Router> = keyof Declared extends keyof Router ? true : never;
const procedureChecks: [
  NamesCheck<RemoteOutputs['admin'], RouterOutputs['admin']>,
  NamesCheck<RemoteOutputs['hosts'], RouterOutputs['hosts']>,
  NamesCheck<RemoteOutputs['remote'], RouterOutputs['remote']>,
] = [true, true, true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): RemoteQueryProcedure<I, O> {
  return procedure as RemoteQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): RemoteMutationProcedure<I, O> {
  return procedure as RemoteMutationProcedure<I, O>;
}

registerRemoteHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useRemoteApi: () => {
    const trpc = useTRPC();
    return useMemo<RemoteApi>(
      () => ({
        admin: {
          status: query(trpc.admin.status),
          users: query(trpc.admin.users),
          setHostAccess: mutation(trpc.admin.setHostAccess),
          setRole: mutation(trpc.admin.setRole),
        },
        hosts: {
          pathFilter: () => trpc.hosts.pathFilter(),
          list: query(trpc.hosts.list),
          sshConfig: query(trpc.hosts.sshConfig),
          sshKeys: query(trpc.hosts.sshKeys),
          setActive: mutation(trpc.hosts.setActive),
          create: mutation(trpc.hosts.create),
          delete: mutation(trpc.hosts.delete),
          test: mutation(trpc.hosts.test),
          setSshConfig: mutation(trpc.hosts.setSshConfig),
          importSshConfig: mutation(trpc.hosts.importSshConfig),
          generateSshKey: mutation(trpc.hosts.generateSshKey),
          deleteSshKey: mutation(trpc.hosts.deleteSshKey),
          setCredential: mutation(trpc.hosts.setCredential),
        },
        remote: {
          pathFilter: () => trpc.remote.pathFilter(),
          tailscaleStatus: query(trpc.remote.tailscaleStatus),
          tailscaleAccounts: query(trpc.remote.tailscaleAccounts),
          tailscaleInstall: mutation(trpc.remote.tailscaleInstall),
          tailscaleLoginUrl: mutation(trpc.remote.tailscaleLoginUrl),
          tailscaleUp: mutation(trpc.remote.tailscaleUp),
          tailscaleDown: mutation(trpc.remote.tailscaleDown),
          tailscaleLogout: mutation(trpc.remote.tailscaleLogout),
          tailscaleServe: mutation(trpc.remote.tailscaleServe),
          tailscaleFunnel: mutation(trpc.remote.tailscaleFunnel),
          tailscalePing: mutation(trpc.remote.tailscalePing),
          tailscaleSetExitNode: mutation(trpc.remote.tailscaleSetExitNode),
          tailscalePrefs: mutation(trpc.remote.tailscalePrefs),
          peerToSshHost: mutation(trpc.remote.peerToSshHost),
          tailscaleNetcheck: mutation(trpc.remote.tailscaleNetcheck),
          taildropReceive: mutation(trpc.remote.taildropReceive),
          taildropSend: mutation(trpc.remote.taildropSend),
          tailscaleSetRoutes: mutation(trpc.remote.tailscaleSetRoutes),
          tailscaleAdvertiseExitNode: mutation(trpc.remote.tailscaleAdvertiseExitNode),
          tailscaleDnsStatus: mutation(trpc.remote.tailscaleDnsStatus),
          tailscaleServeMapping: mutation(trpc.remote.tailscaleServeMapping),
          tailscaleSwitchAccount: mutation(trpc.remote.tailscaleSwitchAccount),
          tailscaleLockStatus: mutation(trpc.remote.tailscaleLockStatus),
          tailscaleBugReport: mutation(trpc.remote.tailscaleBugReport),
          tailscaleUpdateCheck: mutation(trpc.remote.tailscaleUpdateCheck),
          tailscaleUpdateApply: mutation(trpc.remote.tailscaleUpdateApply),
          tailscaleWhois: mutation(trpc.remote.tailscaleWhois),
        },
      }),
      [trpc],
    );
  },
  useClient: () => {
    const client = useTRPCClient();
    return {
      hosts: {
        list: {
          query: (input) => client.hosts.list.query(input),
        },
      },
    };
  },
  openPanel: (id) => openPanel(id as PanelId),
  useHostSwitcherPlaced: () =>
    useAppStore((state) => isShellElementVisible(state.shellLayout, 'host-switcher')),
  setAuthDialogOpen: (open) => useAppStore.getState().setAuthDialogOpen(open),
  useVaultStore: (selector) =>
    useVaultStore((state) => selector(state as unknown as RemoteVaultState)),
});
