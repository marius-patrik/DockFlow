import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chmod, readdir, readFile, rm, writeFile } from 'node:fs/promises';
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
  if (resolved !== dirs.sshDir && !resolved.startsWith(dirs.sshDir + path.sep)) {
    throw new Error(
      `identity file ${JSON.stringify(identityFile)} is outside the account SSH home; ` +
        'generate a key in the account SSH identity or supply the key via Keychain',
    );
  }
  return resolved;
}

export const SSH_CONFIG_MAX_BYTES = 64 * 1024;

/**
 * Validate an account-supplied ssh config. `Include` is refused: it
 * would pull files from the server filesystem into the account's
 * config. Everything else is the account's own OpenSSH config.
 */
export function validateSshConfigText(text: string): string {
  if (Buffer.byteLength(text, 'utf8') > SSH_CONFIG_MAX_BYTES) {
    throw new Error(`ssh config exceeds ${SSH_CONFIG_MAX_BYTES} bytes`);
  }
  const lines = text.split('\n');
  for (const [index, line] of lines.entries()) {
    if (/^\s*include[\s=]/i.test(line)) {
      throw new Error(
        `ssh config line ${index + 1}: Include is not allowed in an account config; ` +
          'paste the included hosts directly',
      );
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
  const validated = validateSshConfigText(text);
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
    const publicKey = await readFile(path.join(dirs.keysDir, `${entry}.pub`), 'utf8')
      .then((text) => text.trim())
      .catch((error: unknown) => {
        ignoreCaughtError(
          'entries in user ssh dir',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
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
 * Environment for an ssh spawn on behalf of one account: the server
 * agent is never offered (`SSH_AUTH_SOCK`/`SSH_AGENT_PID` stripped —
 * a user who wants an agent sets `IdentityAgent` in their own
 * config), and `HOME` is the account home so `~/…` in the account
 * config resolves inside the account tree.
 */
/** Account home for restricted-env spawns (terminal/ACP allowlists). */
export function userSshHome(userId: string): string {
  return ensureUserSshDirSync(userId).home;
}

export function sshSpawnEnv(
  ownerId: string,
  extra: Record<string, string> = {},
  base: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const dirs = ensureUserSshDirSync(ownerId);
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(base)) {
    if (value !== undefined) env[key] = value;
  }
  delete env.SSH_AUTH_SOCK;
  delete env.SSH_AGENT_PID;
  return { ...env, ...extra, HOME: dirs.home };
}
