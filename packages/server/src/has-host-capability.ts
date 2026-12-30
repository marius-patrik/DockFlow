import type { HostCapabilityAccess } from '@dockflow/client/db/tables/host-capability-grants';
import { capabilityAllows } from './capability-allows';
import { hasHostAccess } from './has-host-access';
import { listCapabilityGrants } from './list-capability-grants';
import { userWorkspaceRoot } from './user-workspace-root';

export async function hasHostCapability(input: {
  userId: string;
  host: string;
  path: string;
  access: HostCapabilityAccess;
}): Promise<boolean> {
  const [grants, fullHostAccess] = await Promise.all([
    listCapabilityGrants(input.userId),
    hasHostAccess(input.userId),
  ]);
  return capabilityAllows({
    grants,
    fullHostAccess,
    ownRoot: userWorkspaceRoot(input.userId).root,
    host: input.host,
    path: input.path,
    access: input.access,
  });
}
