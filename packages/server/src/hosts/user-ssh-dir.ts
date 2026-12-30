import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { userWorkspaceRoot } from '../user-workspace-root';

/**
 * Per-account SSH identity (.agents/plans/anyone-ssh-and-invites.md,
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

export const SSH_CONFIG_MAX_BYTES = 64 * 1024;

export const SSH_KEY_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export interface SshKeyInfo {
  name: string;
  /** Public key line to install on the remote; null if the .pub is missing. */
  publicKey: string | null;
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
