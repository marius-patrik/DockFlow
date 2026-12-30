import { getDb } from '@dockflow/client/db/index';
import {
  type HostCapabilityAccess,
  hostCapabilityGrants,
} from '@dockflow/client/db/tables/host-capability-grants';
import { TRPCError } from '@trpc/server';
import type { CapabilityGrant } from './user-workspace-data';
import { validateCapabilityGrant } from './validate-capability-grant';
import { writeAuditAndOutbox } from './write-audit-and-outbox';

export async function grantHostCapability(input: {
  userId: string;
  grantedBy: string;
  grant: CapabilityGrant;
}): Promise<CapabilityGrant> {
  const db = getDb();
  if (!db) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Database unavailable' });
  const grant = validateCapabilityGrant(input.grant);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(hostCapabilityGrants)
      .values({ userId: input.userId, grantedBy: input.grantedBy, ...grant })
      .onConflictDoUpdate({
        target: [
          hostCapabilityGrants.userId,
          hostCapabilityGrants.host,
          hostCapabilityGrants.pathPrefix,
        ],
        set: { access: grant.access, grantedBy: input.grantedBy, updatedAt: new Date() },
      })
      .returning({
        host: hostCapabilityGrants.host,
        pathPrefix: hostCapabilityGrants.pathPrefix,
        access: hostCapabilityGrants.access,
      });
    if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
    await writeAuditAndOutbox(tx, {
      userId: input.grantedBy,
      actorType: 'user',
      actorId: input.grantedBy,
      action: 'account.host-capability.granted',
      entityType: 'user',
      entityId: input.userId,
      metadata: { host: grant.host, pathPrefix: grant.pathPrefix, access: grant.access },
      topic: 'account.host-access.changed',
      payload: { userId: input.userId, host: grant.host, access: grant.access },
    });
    return { ...row, access: row.access as HostCapabilityAccess };
  });
}
