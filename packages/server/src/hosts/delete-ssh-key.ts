import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';
import { validateSshKeyName } from './validate-ssh-key-name';

export async function deleteSshKey(userId: string, name: string): Promise<boolean> {
  const dirs = ensureUserSshDirSync(userId);
  const keyName = validateSshKeyName(name);
  const keyPath = path.join(dirs.keysDir, keyName);
  const existed = existsSync(keyPath);
  await rm(keyPath, { force: true });
  await rm(`${keyPath}.pub`, { force: true });
  return existed;
}
