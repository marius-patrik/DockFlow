import { createHash, randomBytes } from 'node:crypto';
import {
  NODE_SHARE_ROLES,
  type NodeShareRole,
  nodeShares,
  nodes,
  SHARE_LINK_ROLES,
  type ShareLinkRole,
  shareLinks,
  workspaceMembers,
} from '@dockflow/client/db/schema';
import { and, asc, eq, gt, isNull, or, sql } from 'drizzle-orm';
import type { requireDb } from './procedure';

/**
 * Node sharing mechanism (database.md §1): grants and hashed-token
 * links on `nodes.id`, resolved with subtree inheritance — a share
 * on a folder covers its descendants, the strongest live role wins,
 * revoked/expired grants resolve to nothing. Only the SHA-256 hash
 * of a link token is stored; the plaintext is returned once at
 * creation (workspace-invite discipline). Granting is owner-scoped
 * at the procedure layer; this module owns the row mechanics.
 */

type Db = ReturnType<typeof requireDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type SharingDb = Db | Tx;

const ROLE_RANK: Record<NodeShareRole, number> = {
  viewer: 1,
  commenter: 2,
  editor: 3,
  owner: 4,
};

export function shareRoleRank(role: NodeShareRole): number {
  return ROLE_RANK[role];
}

/** Strongest of the given roles, or null when none grant access. */
export function strongestShareRole(
  roles: readonly (NodeShareRole | null | undefined)[],
): NodeShareRole | null {
  let best: NodeShareRole | null = null;
  for (const role of roles) {
    if (role && (best === null || ROLE_RANK[role] > ROLE_RANK[best])) best = role;
  }
  return best;
}

export function isNodeShareRole(value: string): value is NodeShareRole {
  return (NODE_SHARE_ROLES as readonly string[]).includes(value);
}

export function isShareLinkRole(value: string): value is ShareLinkRole {
  return (SHARE_LINK_ROLES as readonly string[]).includes(value);
}

/** SHA-256 hex of a presented link token; only this reaches storage/SQL. */
export function hashShareToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface GrantNodeShareInput {
  nodeId: string;
  workspaceId: string;
  subjectUserId?: string | undefined;
  subjectWorkspaceId?: string | undefined;
  role: NodeShareRole;
  grantedBy: string;
  expiresAt?: Date | null;
}

/**
 * Grant (or re-grant) one subject a role on a node. Exactly one
 * subject is required — the exclusive arc the table CHECK also
 * enforces. A live grant for the same subject updates in place.
 */
export async function grantNodeShare(db: SharingDb, input: GrantNodeShareInput) {
  const subjects = [input.subjectUserId, input.subjectWorkspaceId].filter(Boolean);
  if (subjects.length !== 1) {
    throw new Error('node share needs exactly one subject (user or workspace)');
  }
  if (!isNodeShareRole(input.role)) throw new Error(`unknown share role: ${input.role}`);
  const subjectCondition = input.subjectUserId
    ? eq(nodeShares.subjectUserId, input.subjectUserId)
    : eq(nodeShares.subjectWorkspaceId, input.subjectWorkspaceId as string);
  const [live] = await db
    .select({ id: nodeShares.id })
    .from(nodeShares)
    .where(and(eq(nodeShares.nodeId, input.nodeId), subjectCondition, isNull(nodeShares.revokedAt)))
    .limit(1);
  if (live) {
    const [row] = await db
      .update(nodeShares)
      .set({
        role: input.role,
        grantedBy: input.grantedBy,
        expiresAt: input.expiresAt ?? null,
        updatedAt: new Date(),
      })
      .where(eq(nodeShares.id, live.id))
      .returning();
    return row;
  }
  const [row] = await db
    .insert(nodeShares)
    .values({
      nodeId: input.nodeId,
      workspaceId: input.workspaceId,
      subjectUserId: input.subjectUserId ?? null,
      subjectWorkspaceId: input.subjectWorkspaceId ?? null,
      role: input.role,
      grantedBy: input.grantedBy,
      expiresAt: input.expiresAt ?? null,
    })
    .returning();
  return row;
}

export async function revokeNodeShare(
  db: SharingDb,
  input: { shareId: string; workspaceId: string },
): Promise<boolean> {
  const rows = await db
    .update(nodeShares)
    .set({ revokedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(nodeShares.id, input.shareId),
        eq(nodeShares.workspaceId, input.workspaceId),
        isNull(nodeShares.revokedAt),
      ),
    )
    .returning({ id: nodeShares.id });
  return rows.length > 0;
}

export async function listNodeShares(db: SharingDb, nodeId: string) {
  return db
    .select()
    .from(nodeShares)
    .where(and(eq(nodeShares.nodeId, nodeId), isNull(nodeShares.revokedAt)))
    .orderBy(asc(nodeShares.createdAt), asc(nodeShares.id));
}

export interface CreateShareLinkInput {
  nodeId: string;
  workspaceId: string;
  role: ShareLinkRole;
  createdBy: string;
  expiresAt: Date;
}

/** Create a share link; the plaintext token is returned exactly once. */
export async function createShareLink(db: SharingDb, input: CreateShareLinkInput) {
  if (!isShareLinkRole(input.role)) {
    throw new Error(`share links never grant role: ${input.role}`);
  }
  if (input.expiresAt.getTime() <= Date.now()) {
    throw new Error('share link expiry must be in the future');
  }
  const token = randomBytes(32).toString('base64url');
  const [row] = await db
    .insert(shareLinks)
    .values({
      nodeId: input.nodeId,
      workspaceId: input.workspaceId,
      tokenHash: hashShareToken(token),
      role: input.role,
      createdBy: input.createdBy,
      expiresAt: input.expiresAt,
    })
    .returning();
  if (!row) throw new Error('share link insert returned nothing');
  return { link: row, token };
}

export async function revokeShareLink(
  db: SharingDb,
  input: { linkId: string; workspaceId: string },
): Promise<boolean> {
  const rows = await db
    .update(shareLinks)
    .set({ revokedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(shareLinks.id, input.linkId),
        eq(shareLinks.workspaceId, input.workspaceId),
        isNull(shareLinks.revokedAt),
      ),
    )
    .returning({ id: shareLinks.id });
  return rows.length > 0;
}

export async function listShareLinks(db: SharingDb, nodeId: string) {
  const rows = await db
    .select()
    .from(shareLinks)
    .where(and(eq(shareLinks.nodeId, nodeId), isNull(shareLinks.revokedAt)))
    .orderBy(asc(shareLinks.createdAt), asc(shareLinks.id));
  // Token hashes never leave the server, even to the link's owner.
  return rows.map(({ tokenHash: _tokenHash, ...rest }) => rest);
}

/**
 * Resolve a presented link token to its live grant, stamping
 * `last_used_at`. Unknown, revoked and expired tokens all resolve
 * to null — indistinguishable from outside.
 */
export async function resolveShareLink(db: SharingDb, token: string) {
  if (!token) return null;
  const [row] = await db
    .select()
    .from(shareLinks)
    .where(
      and(
        eq(shareLinks.tokenHash, hashShareToken(token)),
        isNull(shareLinks.revokedAt),
        gt(shareLinks.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!row) return null;
  await db.update(shareLinks).set({ lastUsedAt: new Date() }).where(eq(shareLinks.id, row.id));
  return {
    linkId: row.id,
    nodeId: row.nodeId,
    workspaceId: row.workspaceId,
    role: row.role as ShareLinkRole,
    expiresAt: row.expiresAt,
  };
}

/**
 * Effective share role for a user on a node: live grants on the node
 * or any ancestor, addressed to the user or to a workspace they
 * belong to; strongest wins. Node ownership itself is the caller's
 * check (`node-permissions.ts`) — this answers the share path only.
 */
export async function effectiveNodeShareRole(
  db: SharingDb,
  input: { nodeId: string; userId: string },
): Promise<NodeShareRole | null> {
  const memberWorkspaces = db
    .select({ workspaceId: workspaceMembers.workspaceId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, input.userId));
  const rows = await db
    .select({ role: nodeShares.role })
    .from(nodeShares)
    .where(
      and(
        sql`${nodeShares.nodeId} in (
          with recursive chain as (
            select id, parent_id from ${nodes} where id = ${input.nodeId}
            union all
            select n.id, n.parent_id from ${nodes} n
            join chain c on n.id = c.parent_id
          ) select id from chain
        )`,
        or(
          eq(nodeShares.subjectUserId, input.userId),
          sql`${nodeShares.subjectWorkspaceId} in (${memberWorkspaces})`,
        ),
        isNull(nodeShares.revokedAt),
        or(isNull(nodeShares.expiresAt), gt(nodeShares.expiresAt, new Date())),
      ),
    );
  return strongestShareRole(rows.map((row) => (isNodeShareRole(row.role) ? row.role : null)));
}
