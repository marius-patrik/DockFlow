import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * In-memory SSH credential for one user+host (.agents/notes/plans/remote-host-shell.md).
 * The secret comes from the client's unlocked Keychain vault, lives only
 * in this map (15 min TTL), and is materialised per spawn as a 0600 temp
 * key / SSH_ASKPASS helper that is deleted when the spawn ends. It is
 * never persisted, logged, or returned by any procedure.
 */
export interface HostCredential {
  kind: 'key' | 'password';
  secret: string;
  passphrase?: string | undefined;
}

const TTL_MS = 15 * 60 * 1000;
const store = new Map<string, { credential: HostCredential; expiresAt: number }>();
const keyOf = (userId: string, hostId: number) => `${userId}:${hostId}`;

export function setHostCredential(
  userId: string,
  hostId: number,
  credential: HostCredential,
): void {
  store.set(keyOf(userId, hostId), { credential, expiresAt: Date.now() + TTL_MS });
}
export function clearHostCredential(userId: string, hostId: number): void {
  store.delete(keyOf(userId, hostId));
}
export function getHostCredential(userId: string, hostId: number): HostCredential | null {
  const entry = store.get(keyOf(userId, hostId));
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    store.delete(keyOf(userId, hostId));
    return null;
  }
  return entry.credential;
}

export interface MaterialisedCredential {
  /** Extra ssh argv (identity file / auth preferences). */
  args: string[];
  env: Record<string, string>;
  cleanup: () => Promise<void>;
}

/** Write the credential to a private temp dir for one ssh spawn. */
export async function materialiseCredential(
  credential: HostCredential,
): Promise<MaterialisedCredential> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dockflow-ssh-'));
  await chmod(dir, 0o700);
  const cleanup = async () => rm(dir, { recursive: true, force: true });
  const askpass = path.join(dir, 'askpass.sh');
  const answer = credential.kind === 'password' ? credential.secret : (credential.passphrase ?? '');
  await writeFile(askpass, `#!/bin/sh\nprintf '%s' "$DOCKFLOW_SSH_ANSWER"\n`, { mode: 0o700 });
  const env: Record<string, string> = {
    SSH_ASKPASS: askpass,
    SSH_ASKPASS_REQUIRE: 'force',
    DOCKFLOW_SSH_ANSWER: answer,
    DISPLAY: process.env.DISPLAY ?? ':0',
  };
  if (credential.kind === 'password') {
    return {
      args: [
        '-o',
        'BatchMode=no',
        '-o',
        'PreferredAuthentications=password,keyboard-interactive',
        '-o',
        'PubkeyAuthentication=no',
        '-o',
        'NumberOfPasswordPrompts=1',
      ],
      env,
      cleanup,
    };
  }
  const keyPath = path.join(dir, 'id_key');
  await writeFile(
    keyPath,
    credential.secret.endsWith('\n') ? credential.secret : `${credential.secret}\n`,
    { mode: 0o600 },
  );
  return {
    args: ['-i', keyPath, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=no'],
    env,
    cleanup,
  };
}
