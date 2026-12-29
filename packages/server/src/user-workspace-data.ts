import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { HostCapabilityAccess } from '@dockflow/client/db/tables/host-capability-grants';

/**
 * Per-user workspace roots + host capability grants (anyone programme,
 * TODO row 43). Every account owns a data root under a configurable
 * base (`DOCKFLOW_USER_WORKSPACE_DIR`, default `<cwd>/data/users`):
 * `<base>/<sha256(userId)[:32]>/{files,data,cache}` at mode 0700, so
 * accounts never share a tree and a user id can never traverse out of
 * the base. Access to anything outside the own root is a capability
 * grant per host/path (`host_capability_grants`), resolved here as a
 * pure function; the legacy host-access boolean is a full-host grant.
 */

export const USER_WORKSPACE_SUBDIRS = ['files', 'data', 'cache'] as const;

export function userWorkspaceBase(env: Record<string, string | undefined> = process.env): string {
  const configured = env.DOCKFLOW_USER_WORKSPACE_DIR?.trim();
  if (configured) {
    if (!path.isAbsolute(configured)) {
      throw new Error(`DOCKFLOW_USER_WORKSPACE_DIR must be absolute, got: ${configured}`);
    }
    return path.normalize(configured);
  }
  return path.join(process.cwd(), 'data', 'users');
}

/** Deterministic, traversal-proof directory name for one account. */
export function userWorkspaceDirName(userId: string): string {
  const id = userId.trim();
  if (!id) throw new Error('userId must not be empty');
  return createHash('sha256').update(id).digest('hex').slice(0, 32);
}

export interface UserWorkspaceRoot {
  root: string;
  files: string;
  data: string;
  cache: string;
}

export function userWorkspaceRoot(
  userId: string,
  env: Record<string, string | undefined> = process.env,
): UserWorkspaceRoot {
  const root = path.join(userWorkspaceBase(env), userWorkspaceDirName(userId));
  return {
    root,
    files: path.join(root, 'files'),
    data: path.join(root, 'data'),
    cache: path.join(root, 'cache'),
  };
}

/** Create the account's root + subdirs (0700); idempotent. */
export async function ensureUserWorkspace(
  userId: string,
  env: Record<string, string | undefined> = process.env,
): Promise<UserWorkspaceRoot> {
  const dirs = userWorkspaceRoot(userId, env);
  for (const dir of [dirs.root, dirs.files, dirs.data, dirs.cache]) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
  }
  return dirs;
}

export interface CapabilityGrant {
  host: string;
  pathPrefix: string;
  access: HostCapabilityAccess;
}

export function validateCapabilityGrant(input: CapabilityGrant): CapabilityGrant {
  const host = input.host.trim();
  if (!host || host.length > 200 || /[\0\s]/.test(host)) {
    throw new Error('capability grant host must be 1-200 characters without whitespace');
  }
  const pathPrefix = input.pathPrefix.trim();
  if (!path.isAbsolute(pathPrefix) && !/^[A-Za-z]:[\\/]/.test(pathPrefix)) {
    throw new Error(`capability grant path prefix must be absolute, got: ${pathPrefix}`);
  }
  if (pathPrefix.includes('\0')) throw new Error('capability grant path prefix is invalid');
  if (input.access !== 'read' && input.access !== 'write') {
    throw new Error(`capability grant access must be read or write, got: ${input.access}`);
  }
  const normalized = path.normalize(pathPrefix);
  return {
    host,
    pathPrefix: normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized,
    access: input.access,
  };
}

function isWithin(prefix: string, candidate: string): boolean {
  const root = path.normalize(prefix);
  const target = path.normalize(candidate);
  return target === root || target.startsWith(root + path.sep);
}

/**
 * Resolve one access question. Write implies read. The account's own
 * workspace root on the local host is always writable; a full-host
 * grant (legacy host access / owner) covers everything; otherwise a
 * scoped grant must match host + path prefix + access level.
 */
export function capabilityAllows(input: {
  grants: readonly CapabilityGrant[];
  fullHostAccess: boolean;
  ownRoot: string;
  host: string;
  path: string;
  access: HostCapabilityAccess;
}): boolean {
  if (!path.isAbsolute(input.path) && !/^[A-Za-z]:[\\/]/.test(input.path)) return false;
  if (input.host === 'local' && isWithin(input.ownRoot, input.path)) return true;
  if (input.fullHostAccess) return true;
  return input.grants.some(
    (grant) =>
      grant.host === input.host &&
      isWithin(grant.pathPrefix, input.path) &&
      (grant.access === 'write' || input.access === 'read'),
  );
}
