import path from 'node:path';
import { userWorkspaceRoot } from '../user-workspace-root';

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
