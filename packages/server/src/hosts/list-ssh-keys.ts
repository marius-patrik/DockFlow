import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';
import type { SshKeyInfo } from './user-ssh-dir';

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
