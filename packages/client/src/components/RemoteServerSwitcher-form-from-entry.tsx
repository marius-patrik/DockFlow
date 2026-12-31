import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import type { ServerForm } from '@dockflow/plugin-remote/components/RemoteServerSwitcher';

export function formFromEntry(entry: RemoteServerEntry): ServerForm {
  return {
    name: entry.name,
    origin: entry.origin,
    authMethod: entry.authMethod,
    transport: entry.transport,
    sshHostname: entry.ssh?.hostname ?? '',
    sshUsername: entry.ssh?.username ?? '',
    sshPort: String(entry.ssh?.port ?? 22),
    sshAlias: entry.ssh?.alias ?? '',
    sshIdentityFile: entry.ssh?.identityFile ?? '',
    sshProxyJump: entry.ssh?.proxyJump ?? '',
    color: entry.color ?? '',
    icon: entry.icon ?? '',
  };
}
