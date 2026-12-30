import type { HostAuthMethod, HostInfo } from '@dockflow/client/lib/host-types';
import type { SshHost } from '../db/schema';

export function hostInfo(row: SshHost): HostInfo {
  return {
    id: row.id,
    ownerId: row.userId,
    name: row.name,
    kind: 'ssh',
    hostname: row.hostname,
    username: row.username,
    port: row.port,
    identityFile: row.identityFile,
    proxyJump: row.proxyJump,
    defaultPath: row.defaultPath,
    sshAlias: row.sshAlias,
    source: row.source === 'ssh-config' ? 'ssh-config' : 'manual',
    authMethod: (['agent', 'identity-file', 'keychain-key', 'keychain-password'].includes(
      row.authMethod,
    )
      ? row.authMethod
      : 'agent') as HostAuthMethod,
    credentialItemId: row.credentialItemId,
  };
}
