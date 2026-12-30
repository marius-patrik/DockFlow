import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { type UserSshDir, userSshDir } from './user-ssh-dir';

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
