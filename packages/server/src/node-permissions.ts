import type { WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import { sql } from 'drizzle-orm';

/**
 * Inherited node permissions (database.md §2, PLAN row: DB checklist:
 * multi-tenancy isolation).
 *
 * Effective role for a node = the caller's membership role in the
 * node's workspace, resolved by walking folder ancestors with a
 * recursive CTE. The walk is the security check, not decoration:
 * until composite tenant FKs land, a `parent_id` can point across
 * tenants, so any ancestor in a different workspace, a cycle, or a
 * chain deeper than the cap resolves to no access — fail-closed,
 * never a permissive fallback. The node owner keeps `owner` even if
 * their membership row is missing (personal-workspace shape).
 *
 * Resolutions are cached per (workspace, user, node) with a short TTL
 * and a per-workspace version: membership changes bump the workspace
 * version, so a cached role can never leak across a workspace
 * boundary or survive a role change in its own workspace.
 */

const NODE_ANCESTOR_DEPTH_CAP = 64;
const NODE_PERMISSION_CACHE_TTL_MS = 30_000;

export interface NodeAncestorRow {
  id: string;
  parentId: string | null;
  workspaceId: string | null;
  ownerId: string;
  deletedAt: string | Date | null;
  depth: number;
}

export interface NodeAccess {
  role: WorkspaceRole | null;
  workspaceId: string | null;
  /** Node or any ancestor is trashed. */
  trashed: boolean;
  /** Why access resolved the way it did (audit/debug, never a grant). */
  reason:
    | 'owner'
    | 'member'
    | 'not-member'
    | 'node-missing'
    | 'workspace-mismatch'
    | 'cross-workspace-ancestor'
    | 'cycle-or-too-deep';
}

/**
 * Pure evaluation of one ancestor chain (node first, root last).
 * `expectedWorkspaceId` is the workspace the caller asked about: a
 * node living elsewhere is indistinguishable from missing.
 */
export function evaluateNodeAncestry(input: {
  chain: readonly NodeAncestorRow[];
  userId: string;
  expectedWorkspaceId: string;
  membershipRole: WorkspaceRole | null;
}): NodeAccess {
  const { chain, userId, expectedWorkspaceId, membershipRole } = input;
  const node = chain[0];
  if (!node) {
    return { role: null, workspaceId: null, trashed: false, reason: 'node-missing' };
  }
  const trashed = chain.some((row) => row.deletedAt !== null);
  // Legacy unstamped nodes (workspace_id null, pre-contract rows the
  // stamp trigger has not reached) are owner-only: the owner keeps
  // access so existing flows survive, but membership of the asked
  // workspace proves nothing about an unstamped node, so nobody else
  // resolves a role until the row is stamped.
  const legacyUnstamped = node.workspaceId === null;
  if (!legacyUnstamped && node.workspaceId !== expectedWorkspaceId) {
    return { role: null, workspaceId: null, trashed, reason: 'workspace-mismatch' };
  }
  const seen = new Set<string>();
  for (const [index, row] of chain.entries()) {
    if (seen.has(row.id)) {
      return { role: null, workspaceId: node.workspaceId, trashed, reason: 'cycle-or-too-deep' };
    }
    seen.add(row.id);
    const foreignAncestor = legacyUnstamped
      ? row.workspaceId !== null && row.workspaceId !== expectedWorkspaceId
      : row.workspaceId !== node.workspaceId;
    if (foreignAncestor) {
      return {
        role: null,
        workspaceId: node.workspaceId,
        trashed,
        reason: 'cross-workspace-ancestor',
      };
    }
    const next = chain[index + 1];
    if (next && row.parentId !== next.id) {
      return { role: null, workspaceId: node.workspaceId, trashed, reason: 'cycle-or-too-deep' };
    }
  }
  const root = chain[chain.length - 1];
  if (root && root.parentId !== null) {
    // Chain ended before a root: cycle cut by the CTE path guard or
    // depth cap — either way the ancestry is unproven.
    return { role: null, workspaceId: node.workspaceId, trashed, reason: 'cycle-or-too-deep' };
  }
  if (node.ownerId === userId) {
    return {
      role: 'owner',
      workspaceId: legacyUnstamped ? expectedWorkspaceId : node.workspaceId,
      trashed,
      reason: 'owner',
    };
  }
  if (legacyUnstamped) {
    // workspaceId null keeps this denial out of the cache: stamping
    // the node into the asked workspace must take effect immediately.
    return { role: null, workspaceId: null, trashed, reason: 'not-member' };
  }
  if (membershipRole) {
    return { role: membershipRole, workspaceId: node.workspaceId, trashed, reason: 'member' };
  }
  return { role: null, workspaceId: node.workspaceId, trashed, reason: 'not-member' };
}

interface CacheEntry {
  access: NodeAccess;
  version: number;
  expiresAt: number;
}

/**
 * Permission-resolution cache: keyed by workspace first so entries
 * physically cannot be served for another tenant, versioned per
 * workspace so membership changes invalidate exactly one tenant.
 */
export class NodePermissionCache {
  private entries = new Map<string, CacheEntry>();
  private versions = new Map<string, number>();

  constructor(private ttlMs: number = NODE_PERMISSION_CACHE_TTL_MS) {}

  private key(workspaceId: string, userId: string, nodeId: string): string {
    return `${workspaceId}\n${userId}\n${nodeId}`;
  }

  get(workspaceId: string, userId: string, nodeId: string, now = Date.now()): NodeAccess | null {
    const entry = this.entries.get(this.key(workspaceId, userId, nodeId));
    if (!entry) return null;
    if (entry.expiresAt <= now) return null;
    if (entry.version !== (this.versions.get(workspaceId) ?? 0)) return null;
    return entry.access;
  }

  set(
    workspaceId: string,
    userId: string,
    nodeId: string,
    access: NodeAccess,
    now = Date.now(),
  ): void {
    // Only cache resolutions proven inside this workspace; a
    // mismatch/missing answer must not pin a node to a tenant.
    // Trashed resolutions stay uncached so restore is visible at once;
    // trash/restore also bump the workspace version (node-trash.ts).
    if (access.workspaceId !== workspaceId || access.trashed) return;
    this.entries.set(this.key(workspaceId, userId, nodeId), {
      access,
      version: this.versions.get(workspaceId) ?? 0,
      expiresAt: now + this.ttlMs,
    });
  }

  /** Membership changed in this workspace: drop its cached roles only. */
  invalidateWorkspace(workspaceId: string): void {
    this.versions.set(workspaceId, (this.versions.get(workspaceId) ?? 0) + 1);
  }
}

export const nodePermissionCache = new NodePermissionCache();

export interface SqlExecutor {
  execute: (query: ReturnType<typeof sql>) => Promise<{ rows: Record<string, unknown>[] }>;
}

/**
 * Resolve effective node access through the real database: recursive
 * ancestor walk (path-array cycle guard + depth cap) plus the
 * caller's membership role, evaluated fail-closed above.
 */
export async function resolveNodeAccess(
  tx: SqlExecutor,
  input: { workspaceId: string; nodeId: string; userId: string },
  cache: NodePermissionCache = nodePermissionCache,
): Promise<NodeAccess> {
  const cached = cache.get(input.workspaceId, input.userId, input.nodeId);
  if (cached) return cached;
  const chainResult = await tx.execute(sql`
    with recursive chain as (
      select id, parent_id, workspace_id, owner_id, deleted_at, 0 as depth, array[id] as path
      from nodes where id = ${input.nodeId}
      union all
      select n.id, n.parent_id, n.workspace_id, n.owner_id, n.deleted_at,
             c.depth + 1, c.path || n.id
      from nodes n
      join chain c on n.id = c.parent_id
      where not n.id = any(c.path) and c.depth < ${NODE_ANCESTOR_DEPTH_CAP}
    )
    select id, parent_id, workspace_id, owner_id, deleted_at, depth
    from chain order by depth
  `);
  const chain: NodeAncestorRow[] = chainResult.rows.map((row) => ({
    id: String(row.id),
    parentId: row.parent_id === null ? null : String(row.parent_id),
    workspaceId: row.workspace_id === null ? null : String(row.workspace_id),
    ownerId: String(row.owner_id),
    deletedAt: (row.deleted_at as string | Date | null) ?? null,
    depth: Number(row.depth ?? 0),
  }));
  let membershipRole: WorkspaceRole | null = null;
  if (chain[0]?.workspaceId === input.workspaceId && chain[0].ownerId !== input.userId) {
    const memberResult = await tx.execute(sql`
      select role from workspace_members
      where workspace_id = ${input.workspaceId} and user_id = ${input.userId}
      limit 1
    `);
    const role = memberResult.rows[0]?.role;
    membershipRole = role === 'owner' || role === 'admin' || role === 'member' ? role : null;
  }
  const access = evaluateNodeAncestry({
    chain,
    userId: input.userId,
    expectedWorkspaceId: input.workspaceId,
    membershipRole,
  });
  cache.set(input.workspaceId, input.userId, input.nodeId, access);
  return access;
}
