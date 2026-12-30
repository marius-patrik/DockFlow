import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { HostCredential, MaterialisedCredential } from './credential-session';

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
