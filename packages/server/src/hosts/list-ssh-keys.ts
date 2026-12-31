import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';
import type { SshKeyInfo } from './user-ssh-dir';

/**
 * Key names + public keys only; private material never leaves the
 * server. A symlinked `.pub` is not read: it could point at a server
 * file and leak its contents as a "public key".
 */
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
    const publicPath = path.join(dirs.keysDir, `${entry}.pub`);
    const stat = await lstat(publicPath).catch((error: unknown) => {
      ignoreCaughtError(
        'stat public key in user ssh dir',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    const publicKey =
      stat?.isFile() === true
        ? await readFile(publicPath, 'utf8')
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
