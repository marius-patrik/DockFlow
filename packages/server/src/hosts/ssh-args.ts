import { readFileSync } from 'node:fs';
import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ensureUserSshDirSync, resolveIdentityFile, validateSshConfigText } from './user-ssh-dir';

/**
 * OpenSSH argv for a host, under the owning account's SSH identity
 * (.agents/notes/plans/anyone-ssh-and-invites.md): the account's own
 * config and known_hosts, never the server account's `~/.ssh`.
 * Imported hosts connect via their alias so the account config's
 * ProxyJump/agent/known_hosts apply; manual hosts pass explicit
 * options with the identity file clamped inside the account SSH
 * home. The account config is re-validated at spawn and the safety
 * options below come first (OpenSSH takes the first value), so a
 * config can never make ssh execute on the server or offer server
 * credentials. BatchMode: never hang on a prompt.
 */

/** A destination/jump value must never parse as an ssh option. */
function validateHostToken(label: string, value: string): string {
  const hasControl = [...value].some(
    (char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f,
  );
  if (!value || value.startsWith('-') || /\s/.test(value) || hasControl) {
    throw new Error(
      `SSH host ${label} ${JSON.stringify(value)} is not a valid host value; ` +
        'it must not start with a dash or contain whitespace',
    );
  }
  return value;
}

export function sshArgs(host: HostInfo, extra: string[] = []): string[] {
  if (!host.ownerId) {
    throw new Error(`SSH host ${JSON.stringify(host.name)} has no owning account`);
  }
  const dirs = ensureUserSshDirSync(host.ownerId);
  validateSshConfigText(readFileSync(dirs.config, 'utf8'), host.ownerId);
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
    // First-value wins over the account config: no server command
    // execution, no server credentials or display offered.
    '-o',
    'ProxyCommand=none',
    '-o',
    'PermitLocalCommand=no',
    '-o',
    'KnownHostsCommand=none',
    '-o',
    'GSSAPIAuthentication=no',
    '-o',
    'HostbasedAuthentication=no',
    '-o',
    'ForwardX11=no',
    ...extra,
  ];
  if (host.sshAlias) return [...args, validateHostToken('alias', host.sshAlias)];
  const hostname = validateHostToken('hostname', host.hostname ?? '');
  if (hostname.includes('@')) {
    throw new Error(
      `SSH host hostname ${JSON.stringify(hostname)} must not contain @; put the user in the username field`,
    );
  }
  if (!Number.isInteger(host.port) || host.port < 1 || host.port > 65535) {
    throw new Error(`SSH host port ${JSON.stringify(host.port)} is outside 1-65535`);
  }
  if (host.port !== 22) args.push('-p', String(host.port));
  if (host.identityFile) {
    args.push(
      '-i',
      resolveIdentityFile(host.ownerId, host.identityFile),
      '-o',
      'IdentitiesOnly=yes',
    );
  }
  if (host.proxyJump) args.push('-J', validateHostToken('proxy jump', host.proxyJump));
  const username = host.username ? validateHostToken('username', host.username) : null;
  if (username?.includes('@')) {
    throw new Error(`SSH host username ${JSON.stringify(username)} must not contain @`);
  }
  args.push(username ? `${username}@${hostname}` : hostname);
  return args;
}

/** Single-quote a value for a remote POSIX shell command template. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}
