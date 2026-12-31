import { chmodSync, existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { type UserSshDir, userSshDir } from './user-ssh-dir';

/**
 * Create the account SSH home (0700, empty config 0600); idempotent.
 * A planted symlink anywhere in the tree is refused: following it
 * would read/write server files as the account's SSH identity.
 */
export function ensureUserSshDirSync(
  userId: string,
  env: Record<string, string | undefined> = process.env,
): UserSshDir {
  const dirs = userSshDir(userId, env);
  for (const target of [dirs.home, dirs.sshDir, dirs.keysDir, dirs.config, dirs.knownHosts]) {
    let isSymlink = false;
    try {
      isSymlink = lstatSync(target).isSymbolicLink();
    } catch (error) {
      ignoreCaughtError(
        'stat user ssh dir entry',
        error,
        'absent path is created below; only a symlink refuses',
      );
    }
    if (isSymlink) {
      throw new Error(`account SSH path ${target} is a symlink; refusing to follow it`);
    }
  }
  for (const dir of [dirs.home, dirs.sshDir, dirs.keysDir]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
  }
  if (!existsSync(dirs.config)) writeFileSync(dirs.config, '', { mode: 0o600 });
  return dirs;
}
