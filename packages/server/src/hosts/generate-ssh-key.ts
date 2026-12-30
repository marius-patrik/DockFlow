import { existsSync } from 'node:fs';
import { chmod, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';
import type { SshKeyInfo } from './user-ssh-dir';
import { validateSshKeyName } from './validate-ssh-key-name';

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
