import { realpath } from 'node:fs/promises';
import path from 'node:path';
export const WORKSPACE_ROOT = process.cwd();

export const INTERNAL_ROOT_DIRS = new Set(['data', '.git', '.postgres-data']);

/**
 * Internal root directories for a workspace root. `data/` and
 * `.postgres-data/` are Dockflow app internals only in the Dockflow
 * root; in another repo (active-repo switching, .agents/requirements/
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

export const rootRealPaths = new Map<string, Promise<string>>();
function _getRootRealPath(root: string = WORKSPACE_ROOT): Promise<string> {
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
