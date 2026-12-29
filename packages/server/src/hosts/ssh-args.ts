import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { HostInfo } from '@dockflow/client/lib/host-types';

/**
 * OpenSSH argv for a host. Imported hosts connect via their ssh-config
 * alias so ProxyCommand/agent/known_hosts from the config apply; manual
 * hosts pass explicit options. BatchMode: never hang on a prompt.
 */
export function sshArgs(host: HostInfo, extra: string[] = []): string[] {
  const config = path.join(os.homedir(), '.ssh', 'config');
  const args = [
    ...(existsSync(config) ? ['-F', config] : []),
    // Credential spawns pass BatchMode=no (askpass); OpenSSH takes the
    // first value, so only default to BatchMode when extra doesn't set it.
    ...(extra.some((a) => a.startsWith('BatchMode=')) ? [] : ['-o', 'BatchMode=yes']),
    '-o',
    'ConnectTimeout=10',
    '-o',
    'StrictHostKeyChecking=accept-new',
    ...extra,
  ];
  if (host.sshAlias) return [...args, host.sshAlias];
  if (host.port !== 22) args.push('-p', String(host.port));
  if (host.identityFile) args.push('-i', host.identityFile, '-o', 'IdentitiesOnly=yes');
  if (host.proxyJump) args.push('-J', host.proxyJump);
  args.push(host.username ? `${host.username}@${host.hostname}` : (host.hostname ?? ''));
  return args;
}

/** Single-quote a value for a remote POSIX shell command template. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}
