import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { getDb } from '@dockflow/client/db/index';
import {
  type HostCapabilityAccess,
  hostCapabilityGrants,
} from '@dockflow/client/db/tables/host-capability-grants';
import { hasHostAccess } from './host-access';
import {
  type CapabilityGrant,
  capabilityAllows,
  userWorkspaceRoot,
  validateCapabilityGrant,
} from './user-workspace-data';

/**
 * Host capability resolution (TODO row 43): scoped per-host/path
 * grants from `host_capability_grants`, the account's own workspace
 * root, and the legacy host-access boolean as a full-host grant.
 * Read fresh from Postgres on every gated call so revocation is
 * immediate, matching `hasHostAccess`.
 */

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

export async function requireHostCapability(input: {
  userId: string;
  host: string;
  path: string;
  access: HostCapabilityAccess;
}): Promise<void> {
  if (!(await hasHostCapability(input))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message:
        `No ${input.access} capability grant for ${input.path} on host ${input.host}. ` +
        'An owner or admin can grant it in Settings → Host access.',
    });
  }
}

export async function grantHostCapability(input: {
  userId: string;
  grantedBy: string;
  grant: CapabilityGrant;
}): Promise<CapabilityGrant> {
  const db = getDb();
  if (!db) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Database unavailable' });
  const grant = validateCapabilityGrant(input.grant);
  const [row] = await db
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
  return { ...row, access: row.access as HostCapabilityAccess };
}

export async function revokeHostCapability(input: {
  userId: string;
  host: string;
  pathPrefix: string;
}): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const grant = validateCapabilityGrant({ ...input, access: 'read' });
  const rows = await db
    .delete(hostCapabilityGrants)
    .where(
      and(
        eq(hostCapabilityGrants.userId, input.userId),
        eq(hostCapabilityGrants.host, grant.host),
        eq(hostCapabilityGrants.pathPrefix, grant.pathPrefix),
      ),
    )
    .returning({ id: hostCapabilityGrants.id });
  return rows.length > 0;
}
