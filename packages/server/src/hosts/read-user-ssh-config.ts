import { readFile } from 'node:fs/promises';
import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';

export async function readUserSshConfig(userId: string): Promise<string> {
  const dirs = ensureUserSshDirSync(userId);
  return readFile(dirs.config, 'utf8');
}
