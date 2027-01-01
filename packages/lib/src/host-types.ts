export type HostAuthMethod = 'agent' | 'identity-file' | 'keychain-key' | 'keychain-password';

/** SSH host contract (.agents/requirements/ssh-hosts.md). Local is the built-in host. */
export interface HostInfo {
  id: 'local' | number;
  /** Account that owns this host's SSH identity; null for Local. */
  ownerId: string | null;
  name: string;
  kind: 'local' | 'ssh';
  hostname: string | null;
  username: string | null;
  port: number;
  identityFile: string | null;
  proxyJump: string | null;
  defaultPath: string | null;
  sshAlias: string | null;
  source: 'builtin' | 'manual' | 'ssh-config';
  authMethod: HostAuthMethod;
  credentialItemId: string | null;
}

export const LOCAL_HOST: HostInfo = {
  id: 'local',
  ownerId: null,
  name: 'Local',
  kind: 'local',
  hostname: null,
  username: null,
  port: 22,
  identityFile: null,
  proxyJump: null,
  defaultPath: null,
  sshAlias: null,
  source: 'builtin',
  authMethod: 'agent',
  credentialItemId: null,
};
