import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { lexicallyResolveSymlinks } from './lexically-resolve-symlinks';

/**
 * Single source of truth for workspace path safety (files, document, pdf,
 * ACP). The requested path AND its symlink-resolved target are both
 * checked: `notes.txt -> .env` must not pass just because the requested
 * basename looks harmless (audit 2026-12-27, security #1).
 *
 * Root-level internal directories are always refused, read and write:
 * `data/` holds runtime state incl. plaintext GitHub tokens
 * (`data/gh/<user>/hosts.yml`), profile mirrors and SQLite files;
 * `.git/` config can embed credentialed remote URLs; `.postgres-data/`
 * is the database cluster. Nested folders with these names (e.g.
 * `packages/client/src/data/`) are ordinary project files (code review 2026-12-27,
 * critical #4).
 */

export const WORKSPACE_ROOT = process.cwd();

const INTERNAL_ROOT_DIRS = new Set(['data', '.git', '.postgres-data']);

/**
 * Internal root directories for a workspace root. `data/` and
 * `.postgres-data/` are Dockflow app internals only in the Dockflow
 * root; in another repo (active-repo switching, .agents/notes/plans/
 * repo-selector.md) they are ordinary project folders. `.git/` is
 * internal everywhere (config can embed credentialed remote URLs).
 */
function internalRootDirs(root: string): Set<string> {
  return root === WORKSPACE_ROOT ? INTERNAL_ROOT_DIRS : new Set(['.git']);
}

/** True when a root-relative POSIX path is inside an internal directory. */
export function isInternalWorkspacePath(
  relativePath: string,
  root: string = WORKSPACE_ROOT,
): boolean {
  const first = relativePath.split('/')[0];
  return first !== undefined && internalRootDirs(root).has(first);
}

const rootRealPaths = new Map<string, Promise<string>>();
function getRootRealPath(root: string = WORKSPACE_ROOT): Promise<string> {
  let cached = rootRealPaths.get(root);
  if (!cached) {
    cached = realpath(root).catch(() => root);
    rootRealPaths.set(root, cached);
  }
  return cached;
}

/** Secret-bearing files, hidden and refused like `.env` (everything
 * except the committed example): env files, runner/agent credential
 * files (`.credentials`, `.credentials_rsaparams`), `.netrc`, and
 * private-key material. Listing them invites a click/hover-prefetch
 * that can only fail — or worse, succeed. */
export function isEnvFile(relativePath: string): boolean {
  const base = path.posix.basename(relativePath).toLowerCase();
  if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') return true;
  if (base === '.credentials' || base.startsWith('.credentials_') || base === '.netrc') return true;
  if (/^id_(rsa|ed25519|ecdsa|dsa)$/.test(base)) return true;
  return /\.(pem|p12|pfx|keystore)$/.test(base);
}

export interface WorkspacePath {
  /** Absolute filesystem path (not symlink-resolved). */
  abs: string;
  /** Path relative to the project root, POSIX separators, '' for the root. */
  rel: string;
}

/**
 * Resolve a client-supplied relative path against the project root,
 * rejecting absolute paths, `..` escapes and requested `.env*` names.
 * Callers must still run assertWorkspacePathAllowed() for the
 * symlink-resolved target before touching the filesystem.
 */
export function resolveWorkspacePath(input: string, root: string = WORKSPACE_ROOT): WorkspacePath {
  if (input.includes('\0')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid path' });
  }
  if (path.isAbsolute(input) || /^[a-zA-Z]:[\\/]/.test(input)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Absolute paths are not allowed' });
  }
  const abs = path.resolve(root, input);
  if (abs !== root && !abs.startsWith(root + path.sep)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Path escapes the project root' });
  }
  const rel = path.relative(root, abs).split(path.sep).join('/');
  if (isEnvFile(rel)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Secret files are not accessible through the file explorer',
    });
  }
  if (isInternalWorkspacePath(rel, root)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'App-internal directories are not accessible through the file explorer',
    });
  }
  return { abs, rel };
}

export interface AssertWorkspacePathOptions {
  /**
   * Kept for call-site compatibility: internal directories (`data/`,
   * `.git/`, `.postgres-data/`) are always refused now, read and write.
   */
  forbidInternalDirs?: boolean;
  /**
   * The final component is itself a symlink and the operation acts on the
   * link, not its target (delete / rename-away). The parent chain is
   * still fully checked; the link target is not followed.
   */
  allowFinalSymlink?: boolean;
  /** Workspace root the path belongs to (active repo; default Dockflow). */
  root?: string;
}

/**
 * Check the symlink-resolved target of `abs`: it must stay inside the
 * project root and must not be an env file (or, optionally, inside
 * VCS/database internals) — regardless of the name that was requested.
 * For not-yet-existing paths the deepest existing ancestor is checked,
 * which covers writes through a symlinked directory.
 */
export async function assertWorkspacePathAllowed(
  abs: string,
  options: AssertWorkspacePathOptions = {},
): Promise<void> {
  const root = await getRootRealPath(options.root ?? WORKSPACE_ROOT);
  let current = abs;
  if (options.allowFinalSymlink) {
    const info = await lstat(abs).catch((error: unknown) => {
      ignoreCaughtError(
        'assert workspace path allowed in workspace path',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    if (info?.isSymbolicLink()) current = path.dirname(abs);
  }
  // Existing paths resolve through the kernel; a path that does not
  // exist (yet) resolves lexically, following every symlink component
  // into its target even when that target is absent — a dangling link
  // into `.git/` or onto `.env` is refused exactly like a live one.
  const real =
    (await realpath(current).catch((error: unknown) => {
      ignoreCaughtError(
        'info in workspace path',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    })) ??
    (await lexicallyResolveSymlinks(current).catch(() => {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Path resolves through too many symbolic links',
      });
    }));
  const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
  if (real !== root && !real.startsWith(rootPrefix)) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Path resolves outside the project root',
    });
  }
  const realRel = path.relative(root, real).split(path.sep).join('/');
  if (realRel.split('/').some((segment) => isEnvFile(segment))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Secret files are not accessible through the file explorer',
    });
  }
  if (isInternalWorkspacePath(realRel, options.root ?? WORKSPACE_ROOT)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'App-internal directories are not accessible through the file explorer',
    });
  }
}

/**
 * True when `abs` symlink-resolves (lexically when dangling) to a forbidden target
 * (env file, internal directory, or outside the project root). Listings
 * hide such entries entirely.
 */
export async function resolvesToForbiddenWorkspacePath(
  abs: string,
  rootDir: string = WORKSPACE_ROOT,
): Promise<boolean> {
  try {
    const root = await getRootRealPath(rootDir);
    // Dangling links resolve lexically, so a link into an absent `.git/`
    // or onto an absent `.env` is hidden exactly like a live one.
    const real = (await realpath(abs).catch(() => null)) ?? (await lexicallyResolveSymlinks(abs));
    const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
    if (real !== root && !real.startsWith(rootPrefix)) return true;
    const realRel = path.relative(root, real).split(path.sep).join('/');
    return (
      realRel.split('/').some((segment) => isEnvFile(segment)) ||
      isInternalWorkspacePath(realRel, rootDir)
    );
  } catch (error) {
    ignoreCaughtError(
      'real in workspace path',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return true;
  }
}
