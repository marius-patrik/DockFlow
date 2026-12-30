import { chmodSync, existsSync, lstatSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { chmod, lstat, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { userWorkspaceRoot } from '../user-workspace-data';

/**
 * Per-account SSH identity (.agents/notes/plans/anyone-ssh-and-invites.md,
 * PLAN row 25): SSH configuration and keys belong to the account, not
 * the server process. Each account owns a home under its workspace
 * data root — `<data>/home/.ssh/{config,known_hosts,keys/}` at mode
 * 0700 — and every ssh spawn for that account runs with that config,
 * that known_hosts, `HOME` pointing at the account home (so `~/…`
 * in the account's own config resolves inside the account tree), and
 * no inherited server agent. The server account's `~/.ssh` is never
 * read for another account's connection.
 */

export interface UserSshDir {
  /** Account home; ssh spawns run with HOME set here. */
  home: string;
  sshDir: string;
  config: string;
  knownHosts: string;
  keysDir: string;
}

export function userSshDir(
  userId: string,
  env: Record<string, string | undefined> = process.env,
): UserSshDir {
  const home = path.join(userWorkspaceRoot(userId, env).data, 'home');
  const sshDir = path.join(home, '.ssh');
  return {
    home,
    sshDir,
    config: path.join(sshDir, 'config'),
    knownHosts: path.join(sshDir, 'known_hosts'),
    keysDir: path.join(sshDir, 'keys'),
  };
}

/** Create the account SSH home (0700, empty config 0600); idempotent. */
export function ensureUserSshDirSync(
  userId: string,
  env: Record<string, string | undefined> = process.env,
): UserSshDir {
  const dirs = userSshDir(userId, env);
  // A planted symlink at any leaf would redirect the account identity
  // onto server files (config, known_hosts, keys) — refuse by name.
  for (const leaf of [dirs.home, dirs.sshDir, dirs.keysDir, dirs.config, dirs.knownHosts]) {
    if (lstatSync(leaf, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error(
        `account SSH path ${JSON.stringify(path.basename(leaf))} is a symlink; ` +
          'remove it so the account SSH identity stays inside the account home',
      );
    }
  }
  for (const dir of [dirs.home, dirs.sshDir, dirs.keysDir]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
  }
  if (!existsSync(dirs.config)) writeFileSync(dirs.config, '', { mode: 0o600 });
  return dirs;
}

/**
 * Resolve a host row's identity file inside the owner's SSH home.
 * A bare name means `keys/<name>`; `~/…` expands to the account
 * home; relative paths resolve inside `.ssh/`; absolute paths must
 * already be inside it. Anything escaping — including the server
 * account's own keys — is refused by name.
 */
export function resolveIdentityFile(
  userId: string,
  identityFile: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const dirs = userSshDir(userId, env);
  const value = identityFile.trim();
  if (!value) throw new Error('identity file must not be empty');
  const candidate = value.startsWith('~/')
    ? path.join(dirs.home, value.slice(2))
    : path.isAbsolute(value)
      ? path.normalize(value)
      : value.includes('/')
        ? path.resolve(dirs.sshDir, value)
        : path.join(dirs.keysDir, value);
  const resolved = path.normalize(candidate);
  // Symlink-resolved too: a link inside keys/ must not reach server keys.
  let real = resolved;
  try {
    real = realpathSync(resolved);
  } catch {
    // Broken symlink: lstat still sees it, and it points somewhere
    // this account does not own — refuse rather than follow later.
    if (existsSync(resolved) || lstatSync(resolved, { throwIfNoEntry: false })) {
      real = path.join(path.dirname(dirs.sshDir), 'outside-account-ssh-home');
    }
  }
  const realSshDir = existsSync(dirs.sshDir) ? realpathSync(dirs.sshDir) : dirs.sshDir;
  if (
    (resolved !== dirs.sshDir && !resolved.startsWith(dirs.sshDir + path.sep)) ||
    (real !== realSshDir && !real.startsWith(realSshDir + path.sep))
  ) {
    throw new Error(
      `identity file ${JSON.stringify(identityFile)} is outside the account SSH home; ` +
        'generate a key in the account SSH identity or supply the key via Keychain',
    );
  }
  return resolved;
}

export const SSH_CONFIG_MAX_BYTES = 64 * 1024;

/**
 * Directives that would act on the server, not the remote: run a
 * server command (ProxyCommand, LocalCommand, KnownHostsCommand,
 * Match exec), load server code (PKCS11/SecurityKey providers), pull
 * server files in (Include), send server environment to the remote
 * (SendEnv), bind server ports outside the port-forwards surface
 * (*Forward), or daemonise/tunnel on the server. An account config
 * describes how to reach the account's hosts; it never executes as
 * the server account. ProxyJump stays: it is an SSH hop, not a
 * server command.
 */
const REFUSED_SSH_DIRECTIVES: Record<string, string> = {
  include: 'paste the included hosts directly',
  proxycommand: 'use ProxyJump for an SSH hop',
  proxyusefdpass: 'use ProxyJump for an SSH hop',
  localcommand: 'commands run on the remote host only',
  knownhostscommand: 'known_hosts stays in the account SSH home',
  pkcs11provider: 'supply the key via Keychain or generate one in the account SSH identity',
  securitykeyprovider: 'supply the key via Keychain or generate one in the account SSH identity',
  sendenv: 'server environment is never sent to a remote host',
  localforward: 'use the port forwards surface',
  remoteforward: 'use the port forwards surface',
  dynamicforward: 'use the port forwards surface',
  tunnel: 'tunnelling devices belong to the server host',
  tunneldevice: 'tunnelling devices belong to the server host',
  forkafterauthentication: 'connections stay owned by the server process',
  forwardx11: 'the server display is never forwarded',
  forwardx11trusted: 'the server display is never forwarded',
};

/** Yes-valued forms of these reach server credentials; `no` is fine. */
const NO_ONLY_SSH_DIRECTIVES = new Set([
  'permitlocalcommand',
  'gssapiauthentication',
  'hostbasedauthentication',
]);

/**
 * Clamp a config path value inside the account tree. `~/…` and
 * `%d/…` expand to the account home; other `%` tokens and `$VAR`
 * expansion are refused (they would resolve against the server).
 */
function clampConfigPath(dirs: UserSshDir, keyword: string, value: string, root: string): void {
  const first = value.split(/\s+/)[0] ?? '';
  if (first === 'none' || first === '/dev/null') return;
  if (first.includes('$') || /%(?!d\/|%)/.test(first)) {
    throw new Error(
      `${keyword} ${JSON.stringify(value)} uses server-side expansion; ` +
        'use a path inside the account SSH home (~/.ssh/… or %d/.ssh/…)',
    );
  }
  const expanded = first
    .replaceAll('%%', '\0')
    .replace(/^%d\//, `${dirs.home}/`)
    .replace(/^~\//, `${dirs.home}/`)
    .replaceAll('\0', '%');
  if (!path.isAbsolute(expanded)) {
    // A relative path would resolve against the server process cwd,
    // which varies by spawn site and is never the account's tree.
    throw new Error(
      `${keyword} ${JSON.stringify(value)} is relative; ` +
        'use a path inside the account SSH home (~/.ssh/… or %d/.ssh/…)',
    );
  }
  const resolved = path.normalize(expanded);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error(
      `${keyword} ${JSON.stringify(value)} is outside the account SSH home; ` +
        'generate a key in the account SSH identity or supply the key via Keychain',
    );
  }
}

/**
 * Validate an account-supplied ssh config against the account tree.
 * Runs on write and again at spawn (sshArgs), so a config planted
 * through workspace files or written before a rule existed is held
 * to the same contract.
 */
export function validateSshConfigText(text: string, userId?: string): string {
  if (Buffer.byteLength(text, 'utf8') > SSH_CONFIG_MAX_BYTES) {
    throw new Error(`ssh config exceeds ${SSH_CONFIG_MAX_BYTES} bytes`);
  }
  const dirs = userId ? userSshDir(userId) : null;
  const lines = text.split('\n');
  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^([A-Za-z][A-Za-z0-9]*)[\s=]+(.+)$/.exec(line);
    if (!match) continue;
    const keyword = match[1]!.toLowerCase();
    const value = match[2]!.trim();
    const refuse = (reason: string): never => {
      throw new Error(
        `ssh config line ${index + 1}: ${match[1]} is not allowed in an account config; ${reason}`,
      );
    };
    if (keyword in REFUSED_SSH_DIRECTIVES) refuse(REFUSED_SSH_DIRECTIVES[keyword]!);
    if (NO_ONLY_SSH_DIRECTIVES.has(keyword) && !/^(no|false)$/i.test(value)) {
      refuse('it would use server credentials; set it to no');
    }
    if (keyword === 'match' && /(^|\s)exec(\s|=|$)/i.test(value)) {
      refuse('Match exec runs a server command');
    }
    if (keyword === 'proxyjump' && value.startsWith('-')) {
      refuse('the jump host must not look like an ssh option');
    }
    if (dirs) {
      if (
        keyword === 'identityfile' ||
        keyword === 'certificatefile' ||
        keyword === 'userknownhostsfile' ||
        keyword === 'globalknownhostsfile' ||
        keyword === 'revokedhostkeys'
      ) {
        try {
          clampConfigPath(dirs, match[1]!, value, dirs.sshDir);
        } catch (error) {
          refuse(error instanceof Error ? error.message : 'path outside the account SSH home');
        }
      }
      if (keyword === 'identityagent' || keyword === 'controlpath') {
        try {
          clampConfigPath(dirs, match[1]!, value, dirs.home);
        } catch (error) {
          refuse(error instanceof Error ? error.message : 'path outside the account home');
        }
      }
    } else if (
      keyword === 'identityfile' ||
      keyword === 'certificatefile' ||
      keyword === 'identityagent' ||
      keyword === 'controlpath' ||
      keyword === 'userknownhostsfile' ||
      keyword === 'globalknownhostsfile' ||
      keyword === 'revokedhostkeys'
    ) {
      // No account context: only account-relative shapes pass.
      const first = value.split(/\s+/)[0] ?? '';
      if (
        first !== 'none' &&
        first !== '/dev/null' &&
        !first.startsWith('~/.ssh/') &&
        !first.startsWith('%d/.ssh/') &&
        (first.startsWith('/') ||
          first.startsWith('~') ||
          first.includes('..') ||
          first.includes('$'))
      ) {
        refuse('paths must stay inside the account SSH home (~/.ssh/…)');
      }
    }
  }
  return text.endsWith('\n') || text === '' ? text : `${text}\n`;
}

export async function readUserSshConfig(userId: string): Promise<string> {
  const dirs = ensureUserSshDirSync(userId);
  return readFile(dirs.config, 'utf8');
}

export async function writeUserSshConfig(userId: string, text: string): Promise<string> {
  const dirs = ensureUserSshDirSync(userId);
  const validated = validateSshConfigText(text, userId);
  await writeFile(dirs.config, validated, { mode: 0o600 });
  await chmod(dirs.config, 0o600);
  return validated;
}

const SSH_KEY_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function validateSshKeyName(name: string): string {
  const value = name.trim();
  if (!SSH_KEY_NAME.test(value) || value.endsWith('.pub') || value.includes('..')) {
    throw new Error(
      `ssh key name must be 1-64 characters of letters, digits, dot, dash or underscore, got: ${JSON.stringify(name)}`,
    );
  }
  return value;
}

export interface SshKeyInfo {
  name: string;
  /** Public key line to install on the remote; null if the .pub is missing. */
  publicKey: string | null;
}

/** Key names + public keys only; private material never leaves the server. */
export async function listSshKeys(userId: string): Promise<SshKeyInfo[]> {
  const dirs = ensureUserSshDirSync(userId);
  const entries = await readdir(dirs.keysDir).catch((error: unknown) => {
    ignoreCaughtError(
      'list ssh keys in user ssh dir',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [] as string[];
  });
  const keys: SshKeyInfo[] = [];
  for (const entry of entries.sort()) {
    if (entry.endsWith('.pub')) continue;
    // A symlinked .pub would read an arbitrary server file as a
    // "public key" and return it; only real files in keys/ count.
    const pubPath = path.join(dirs.keysDir, `${entry}.pub`);
    const pubIsFile = await lstat(pubPath)
      .then((stat) => stat.isFile())
      .catch((error: unknown) => {
        ignoreCaughtError(
          'entries in user ssh dir',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return false;
      });
    const publicKey = pubIsFile
      ? await readFile(pubPath, 'utf8')
          .then((text) => text.trim())
          .catch((error: unknown) => {
            ignoreCaughtError(
              'entries in user ssh dir',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return null;
          })
      : null;
    keys.push({ name: entry, publicKey });
  }
  return keys;
}

/** Generate an ed25519 keypair in the account SSH home; returns the public key. */
export async function generateSshKey(userId: string, name: string): Promise<SshKeyInfo> {
  const dirs = ensureUserSshDirSync(userId);
  const keyName = validateSshKeyName(name);
  const keyPath = path.join(dirs.keysDir, keyName);
  if (existsSync(keyPath)) {
    throw new Error(`ssh key ${JSON.stringify(keyName)} already exists`);
  }
  const proc = Bun.spawn(
    ['ssh-keygen', '-t', 'ed25519', '-N', '', '-C', `dockflow-${keyName}`, '-f', keyPath],
    { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' },
  );
  const [stderr, exitCode] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  if (exitCode !== 0) {
    await rm(keyPath, { force: true });
    await rm(`${keyPath}.pub`, { force: true });
    throw new Error(`ssh-keygen failed: ${stderr.trim() || `exit ${exitCode}`}`);
  }
  await chmod(keyPath, 0o600);
  const publicKey = (await readFile(`${keyPath}.pub`, 'utf8')).trim();
  return { name: keyName, publicKey };
}

export async function deleteSshKey(userId: string, name: string): Promise<boolean> {
  const dirs = ensureUserSshDirSync(userId);
  const keyName = validateSshKeyName(name);
  const keyPath = path.join(dirs.keysDir, keyName);
  const existed = existsSync(keyPath);
  await rm(keyPath, { force: true });
  await rm(`${keyPath}.pub`, { force: true });
  return existed;
}

/**
 * Environment for an ssh spawn on behalf of one account: an
 * allowlist (never server secrets), the server agent never offered
 * (`SSH_AUTH_SOCK`/`SSH_AGENT_PID` stripped — a user who wants an
 * agent sets `IdentityAgent` to a socket in their own account
 * home), and `HOME` is the account home so `~/…` in the account
 * config resolves inside the account tree.
 */
/** Account home for restricted-env spawns (terminal/ACP allowlists). */
export function userSshHome(userId: string): string {
  return ensureUserSshDirSync(userId).home;
}

const SSH_SPAWN_ENV_ALLOWLIST = [
  'PATH',
  'LANG',
  'TERM',
  'TZ',
  'TMPDIR',
  // Egress proxy: outbound connections may need it (same set the
  // terminal allowlist carries); it is not a secret.
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'no_proxy',
] as const;

export function sshSpawnEnv(
  ownerId: string,
  extra: Record<string, string> = {},
  base: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const dirs = ensureUserSshDirSync(ownerId);
  // Allowlist, never the server's full environment: server secrets
  // and the server agent stay out of every account ssh spawn, even
  // if a caller passes them in `extra`.
  const env: Record<string, string> = {};
  for (const key of SSH_SPAWN_ENV_ALLOWLIST) {
    const value = base[key];
    if (value !== undefined) env[key] = value;
  }
  for (const [key, value] of Object.entries(base)) {
    if (value !== undefined && key.startsWith('LC_')) env[key] = value;
  }
  const merged: Record<string, string> = { ...env, ...extra, HOME: dirs.home };
  delete merged.SSH_AUTH_SOCK;
  delete merged.SSH_AGENT_PID;
  return merged;
}
