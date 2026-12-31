import { lstatSync, readlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { userSshDir } from './user-ssh-dir';

/**
 * Resolve a host row's identity file inside the owner's SSH home.
 * A bare name means `keys/<name>`; `~/…` expands to the account
 * home; relative paths resolve inside `.ssh/`; absolute paths must
 * already be inside it. Anything escaping — including the server
 * account's own keys, and a planted symlink pointing at them — is
 * refused by name.
 */
export function resolveIdentityFile(
  userId: string,
  identityFile: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const dirs = userSshDir(userId, env);
  const value = identityFile.trim();
  const outside = (): Error =>
    new Error(
      `identity file ${JSON.stringify(identityFile)} is outside the account SSH home; ` +
        'generate a key in the account SSH identity or supply the key via Keychain',
    );
  if (!value) throw new Error('identity file must not be empty');
  const candidate = value.startsWith('~/')
    ? path.join(dirs.home, value.slice(2))
    : path.isAbsolute(value)
      ? path.normalize(value)
      : value.includes('/')
        ? path.resolve(dirs.sshDir, value)
        : path.join(dirs.keysDir, value);
  const resolved = path.normalize(candidate);
  const inside = (candidatePath: string, root: string): boolean =>
    candidatePath === root || candidatePath.startsWith(root + path.sep);
  if (!inside(resolved, dirs.sshDir)) throw outside();
  // A planted symlink inside the tree must not redirect ssh onto a
  // server key. Absent files resolve lexically (ssh reports them).
  let isSymlink = false;
  try {
    isSymlink = lstatSync(resolved).isSymbolicLink();
  } catch (error) {
    ignoreCaughtError(
      'stat identity file in user ssh dir',
      error,
      'absent identity file is reported by ssh at connect time',
    );
  }
  if (isSymlink) {
    const target = path.resolve(path.dirname(resolved), readlinkSync(resolved));
    let real = target;
    let realSshDir = dirs.sshDir;
    try {
      real = realpathSync(resolved);
      realSshDir = realpathSync(dirs.sshDir);
    } catch (error) {
      ignoreCaughtError(
        'realpath identity file in user ssh dir',
        error,
        'dangling symlink target is judged by its lexical path',
      );
    }
    if (!inside(target, dirs.sshDir) && !inside(real, realSshDir)) throw outside();
  }
  return resolved;
}
