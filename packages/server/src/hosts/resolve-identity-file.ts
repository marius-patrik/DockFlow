import path from 'node:path';
import { userSshDir } from './user-ssh-dir';

/**
 * Resolve a host row's identity file inside the owner's SSH home.
 * A bare name means `keys/<name>`; `~/…` expands to the account
 * home; relative paths resolve inside `.ssh/`; absolute paths must
 * already be inside it. Anything escaping — including the server
 * account's own keys — is refused by name.
 */
export function resolveIdentityFile(
  userId: string,
  identityFile: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const dirs = userSshDir(userId, env);
  const value = identityFile.trim();
  if (!value) throw new Error('identity file must not be empty');
  const candidate = value.startsWith('~/')
    ? path.join(dirs.home, value.slice(2))
    : path.isAbsolute(value)
      ? path.normalize(value)
      : value.includes('/')
        ? path.resolve(dirs.sshDir, value)
        : path.join(dirs.keysDir, value);
  const resolved = path.normalize(candidate);
  if (resolved !== dirs.sshDir && !resolved.startsWith(dirs.sshDir + path.sep)) {
    throw new Error(
      `identity file ${JSON.stringify(identityFile)} is outside the account SSH home; ` +
        'generate a key in the account SSH identity or supply the key via Keychain',
    );
  }
  return resolved;
}
