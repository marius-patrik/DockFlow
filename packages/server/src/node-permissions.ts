import type { WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import type { sql } from 'drizzle-orm';

export const NODE_ANCESTOR_DEPTH_CAP = 64;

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
