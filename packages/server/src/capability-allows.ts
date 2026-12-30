import path from 'node:path';
import type { HostCapabilityAccess } from '@dockflow/client/db/tables/host-capability-grants';
import type { CapabilityGrant } from './user-workspace-data';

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
