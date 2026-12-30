import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ensureUserSshDirSync, resolveIdentityFile } from './user-ssh-dir';

/**
 * OpenSSH argv for a host, under the owning account's SSH identity
 * (.agents/notes/plans/anyone-ssh-and-invites.md): the account's own
 * config and known_hosts, never the server account's `~/.ssh`.
 * Imported hosts connect via their alias so the account config's
 * ProxyCommand/agent/known_hosts apply; manual hosts pass explicit
 * options with the identity file clamped inside the account SSH
 * home. BatchMode: never hang on a prompt.
 */
export function sshArgs(host: HostInfo, extra: string[] = []): string[] {
  if (!host.ownerId) {
    throw new Error(`SSH host ${JSON.stringify(host.name)} has no owning account`);
  }
  const dirs = ensureUserSshDirSync(host.ownerId);
  const args = [
    '-F',
    dirs.config,
    // Credential spawns pass BatchMode=no (askpass); OpenSSH takes the
    // first value, so only default to BatchMode when extra doesn't set it.
    ...(extra.some((a) => a.startsWith('BatchMode=')) ? [] : ['-o', 'BatchMode=yes']),
    '-o',
    'ConnectTimeout=10',
    '-o',
    'StrictHostKeyChecking=accept-new',
    '-o',
    `UserKnownHostsFile=${dirs.knownHosts}`,
    '-o',
    'GlobalKnownHostsFile=/dev/null',
    ...extra,
  ];
  if (host.sshAlias) return [...args, host.sshAlias];
  if (host.port !== 22) args.push('-p', String(host.port));
  if (host.identityFile) {
    args.push(
      '-i',
      resolveIdentityFile(host.ownerId, host.identityFile),
      '-o',
      'IdentitiesOnly=yes',
    );
  }
  if (host.proxyJump) args.push('-J', host.proxyJump);
  args.push(host.username ? `${host.username}@${host.hostname}` : (host.hostname ?? ''));
  return args;
}

/** Single-quote a value for a remote POSIX shell command template. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}
