import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';

/**
 * The argv-safe SSH destination for system-login/SSH-key auth, or
 * null when the entry has no SSH target. Callers pass this as one
 * argv element to system OpenSSH (BatchMode, agent/keychain keys);
 * it is never interpolated into a shell string, and no password or
 * passphrase is stored anywhere in the registry.
 */
export function buildSshLoginTarget(entry: RemoteServerEntry): string | null {
  if (!entry.ssh) return null;
  if (entry.ssh.alias) return entry.ssh.alias;
  return entry.ssh.username ? `${entry.ssh.username}@${entry.ssh.hostname}` : entry.ssh.hostname;
}
