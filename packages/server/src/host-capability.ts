import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, or } from 'drizzle-orm';
import { capabilityAllows } from './capability-allows';
import { getDb } from './db';
import {
  type HostCapabilityAccess,
  hostCapabilityGrants,
} from './db/tables/host-capability-grants';
import { encodeTupleCursor, type TupleCursor } from './encode-tuple-cursor';
import { hasHostAccess } from './has-host-access';
import { keysetPage } from './keyset-page';
import type { CapabilityGrant } from './user-workspace-data';
import { userWorkspaceRoot } from './user-workspace-root';
import { validateCapabilityGrant } from './validate-capability-grant';
import { writeAuditAndOutbox } from './write-audit-and-outbox';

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

/** One keyset page of grants on (host, path_prefix) asc (§22). */
export async function listCapabilityGrantsPage(
  userId: string,
  cursor: TupleCursor | null,
  limit: number,
): Promise<{ items: CapabilityGrant[]; nextCursor: string | null }> {
  const db = getDb();
  if (!db) return { items: [], nextCursor: null };
  const rows = await db
    .select({
      host: hostCapabilityGrants.host,
      pathPrefix: hostCapabilityGrants.pathPrefix,
      access: hostCapabilityGrants.access,
    })
    .from(hostCapabilityGrants)
    .where(
      and(
        eq(hostCapabilityGrants.userId, userId),
        cursor
          ? or(
              gt(hostCapabilityGrants.host, cursor.key),
              and(
                eq(hostCapabilityGrants.host, cursor.key),
                gt(hostCapabilityGrants.pathPrefix, cursor.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(asc(hostCapabilityGrants.host), asc(hostCapabilityGrants.pathPrefix))
    .limit(limit + 1);
  const page = keysetPage(
    rows,
    limit,
    (row) => ({ key: row.host, id: row.pathPrefix }),
    encodeTupleCursor,
  );
  return {
    items: page.items.map((row) => ({
      host: row.host,
      pathPrefix: row.pathPrefix,
      access: row.access as HostCapabilityAccess,
    })),
    nextCursor: page.nextCursor,
  };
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
