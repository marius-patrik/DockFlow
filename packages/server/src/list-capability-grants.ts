import { getDb } from '@dockflow/client/db/index';
import {
  type HostCapabilityAccess,
  hostCapabilityGrants,
} from '@dockflow/client/db/tables/host-capability-grants';
import { asc, eq } from 'drizzle-orm';
import type { CapabilityGrant } from './user-workspace-data';

export async function listCapabilityGrants(userId: string): Promise<CapabilityGrant[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select({
      host: hostCapabilityGrants.host,
      pathPrefix: hostCapabilityGrants.pathPrefix,
      access: hostCapabilityGrants.access,
    })
    .from(hostCapabilityGrants)
    .where(eq(hostCapabilityGrants.userId, userId))
    .orderBy(asc(hostCapabilityGrants.host), asc(hostCapabilityGrants.pathPrefix));
  return rows.map((row) => ({
    host: row.host,
    pathPrefix: row.pathPrefix,
    access: row.access as HostCapabilityAccess,
  }));
}
