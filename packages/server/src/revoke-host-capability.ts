import { getDb } from '@dockflow/client/db/index';
import { hostCapabilityGrants } from '@dockflow/client/db/tables/host-capability-grants';
import { and, eq } from 'drizzle-orm';
import { validateCapabilityGrant } from './validate-capability-grant';
import { writeAuditAndOutbox } from './write-audit-and-outbox';

export async function revokeHostCapability(input: {
  userId: string;
  host: string;
  pathPrefix: string;
  revokedBy?: string;
}): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const grant = validateCapabilityGrant({ ...input, access: 'read' });
  return db.transaction(async (tx) => {
    const rows = await tx
      .delete(hostCapabilityGrants)
      .where(
        and(
          eq(hostCapabilityGrants.userId, input.userId),
          eq(hostCapabilityGrants.host, grant.host),
          eq(hostCapabilityGrants.pathPrefix, grant.pathPrefix),
        ),
      )
      .returning({ id: hostCapabilityGrants.id });
    if (rows.length > 0 && input.revokedBy) {
      await writeAuditAndOutbox(tx, {
        userId: input.revokedBy,
        actorType: 'user',
        actorId: input.revokedBy,
        action: 'account.host-capability.revoked',
        entityType: 'user',
        entityId: input.userId,
        metadata: { host: grant.host, pathPrefix: grant.pathPrefix },
        topic: 'account.host-access.changed',
        payload: { userId: input.userId, host: grant.host, access: null },
      });
    }
    return rows.length > 0;
  });
}
