import { lstat, readlink } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/**
 * Resolve symlinks component by component, lexically for the parts that
 * do not exist yet. `realpath` fails outright on a dangling symlink, so
 * a link into an absent target (e.g. `git-link -> .git` in the app
 * container, whose image excludes `.git/`) would otherwise look like an
 * ordinary missing path to the workspace path guard. Here the link
 * target is substituted and resolution continues over the remaining
 * components whether or not they exist, so callers can judge the final
 * lexical target. Throws on a symlink loop (>40 hops, like the kernel).
 */
export async function lexicallyResolveSymlinks(absPath: string): Promise<string> {
  const absolute = path.isAbsolute(absPath) ? absPath : path.join(process.cwd(), absPath);
  let root = path.parse(absolute).root;
  const split = (value: string): string[] =>
    value.split(process.platform === 'win32' ? /[\\/]+/ : path.sep);
  let pending = split(absolute.slice(root.length));
  const resolved: string[] = [];
  let hops = 0;
  while (pending.length > 0) {
    const part = pending.shift();
    if (part === undefined || part === '' || part === '.') continue;
    if (part === '..') {
      resolved.pop();
      continue;
    }
    const candidate = path.join(root, ...resolved, part);
    const info = await lstat(candidate).catch((error: unknown) => {
      ignoreCaughtError(
        'split in lexically resolve symlinks',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    if (!info?.isSymbolicLink()) {
      resolved.push(part);
      continue;
    }
    hops += 1;
    if (hops > 40) {
      throw new Error(`Too many levels of symbolic links: ${absPath}`);
    }
    const target = await readlink(candidate).catch((error: unknown) => {
      ignoreCaughtError(
        'info in lexically resolve symlinks',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    if (target === null) {
      resolved.push(part);
      continue;
    }
    if (path.isAbsolute(target)) {
      // Absolute target replaces everything resolved so far; a relative
      // target resolves against the link's directory, which is exactly
      // the components already in `resolved`.
      root = path.parse(target).root;
      resolved.length = 0;
      pending = [...split(target.slice(root.length)), ...pending];
    } else {
      pending = [...split(target), ...pending];
    }
  }
  return path.join(root, ...resolved);
}
