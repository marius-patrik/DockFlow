import { nodes } from '@dockflow/client/db/schema';
import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { lockNodeSiblingScope } from './node-sibling-name';
import type { requireDb } from './procedure';

/**
 * Folder tree over the unified `nodes` identity table
 * (database.md §1): adjacency list (`parent_id` self-FK) plus
 * recursive-CTE reads, with the PostgreSQL `CYCLE` clause bounding
 * every walk and an application cycle check on move — a node can
 * never be reparented under itself or one of its own descendants,
 * so the tree stays a forest by construction, not by the
 * `nodes_not_own_parent` CHECK alone (that stops only the
 * one-step self-parent).
 *
 * Every read and write is owner-scoped: a foreign node id is
 * indistinguishable from a missing one. Moves lock both rows in
 * id order inside one transaction, so two concurrent moves of
 * the same pair cannot deadlock or interleave into a cycle the
 * ancestor walk already cleared. Trashed nodes do not move and
 * cannot receive children; subtree reads include trashed rows
 * (marked via `deletedAt`) so trash/restore can render them.
 */

type Db = ReturnType<typeof requireDb>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NodeTreeRow {
  id: string;
  parentId: string | null;
  kind: string;
  name: string;
  /** Distance from the walk root: the root itself is depth 0. */
  depth: number;
  version: number;
  deletedAt: Date | null;
}

function requireOwnerId(ownerId: string): string {
  const owner = ownerId.trim();
  if (!owner) throw new Error('nodes-tree: ownerId must not be empty');
  return owner;
}

function requireNodeId(label: string, nodeId: string): string {
  const id = nodeId.trim();
  if (!UUID_RE.test(id)) throw new Error(`nodes-tree: ${label} must be a uuid, got: ${nodeId}`);
  return id;
}

/** Map one raw CTE row to the typed tree row (fail-closed on shape). */
export function nodeTreeRowFromDb(row: Record<string, unknown>): NodeTreeRow {
  const { id, parent_id, kind, name, depth, version, deleted_at } = row;
  if (typeof id !== 'string' || typeof kind !== 'string' || typeof name !== 'string') {
    throw new Error('nodes-tree: malformed tree row from database');
  }
  return {
    id,
    parentId: typeof parent_id === 'string' ? parent_id : null,
    kind,
    name,
    depth: Number(depth),
    version: Number(version),
    deletedAt:
      deleted_at instanceof Date ? deleted_at : deleted_at ? new Date(String(deleted_at)) : null,
  };
}

/**
 * Subtree rooted at `rootId` (root first, depth 0), ordered by
 * depth then case-insensitive name. Empty when the root is
 * missing or foreign. The `CYCLE` clause terminates the walk
 * even if a cycle somehow exists in stored rows.
 */
export async function listNodeSubtree(
  db: Db,
  input: { ownerId: string; rootId: string },
): Promise<NodeTreeRow[]> {
  const ownerId = requireOwnerId(input.ownerId);
  const rootId = requireNodeId('rootId', input.rootId);
  const result = await db.execute(sql`
    with recursive subtree as (
      select id, parent_id, kind, name, version, deleted_at, 0 as depth
      from nodes
      where id = ${rootId} and owner_id = ${ownerId}
      union all
      select n.id, n.parent_id, n.kind, n.name, n.version, n.deleted_at, s.depth + 1
      from nodes n
      join subtree s on n.parent_id = s.id
      where n.owner_id = ${ownerId}
    ) cycle id set is_cycle using path
    select id, parent_id, kind, name, version, deleted_at, depth
    from subtree
    where not is_cycle
    order by depth, lower(name), id
  `);
  return (result.rows as Array<Record<string, unknown>>).map(nodeTreeRowFromDb);
}

/**
 * Ancestor chain starting at `nodeId` itself (depth 0) up to the
 * root, owner-scoped, `CYCLE`-bounded. This is the walk the move
 * guard checks: reparenting under any node whose chain contains
 * the moved node would close a cycle.
 */
export async function listNodeAncestors(
  db: Db,
  input: { ownerId: string; nodeId: string },
): Promise<NodeTreeRow[]> {
  const ownerId = requireOwnerId(input.ownerId);
  const nodeId = requireNodeId('nodeId', input.nodeId);
  const result = await db.execute(sql`
    with recursive ancestors as (
      select id, parent_id, kind, name, version, deleted_at, 0 as depth
      from nodes
      where id = ${nodeId} and owner_id = ${ownerId}
      union all
      select n.id, n.parent_id, n.kind, n.name, n.version, n.deleted_at, a.depth + 1
      from nodes n
      join ancestors a on n.id = a.parent_id
      where n.owner_id = ${ownerId}
    ) cycle id set is_cycle using path
    select id, parent_id, kind, name, version, deleted_at, depth
    from ancestors
    where not is_cycle
    order by depth
  `);
  return (result.rows as Array<Record<string, unknown>>).map(nodeTreeRowFromDb);
}

export type MoveNodeResult =
  | { moved: true; version: number }
  | { moved: false; reason: 'not-found' | 'parent-not-found' | 'cycle' }
  | { moved: false; reason: 'name-conflict'; conflictId: string };

/**
 * Reparent a live node (`newParentId: null` moves it to the
 * root). Refuses — changing nothing — when the node or the new
 * parent is missing, foreign or trashed, and when the new
 * parent is the node itself or one of its descendants.
 */
export async function moveNode(
  db: Db,
  input: { ownerId: string; nodeId: string; newParentId: string | null; now?: Date },
): Promise<MoveNodeResult> {
  const ownerId = requireOwnerId(input.ownerId);
  const nodeId = requireNodeId('nodeId', input.nodeId);
  const newParentId =
    input.newParentId === null ? null : requireNodeId('newParentId', input.newParentId);
  if (newParentId === nodeId) return { moved: false, reason: 'cycle' };
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    // Sibling-name scope first (same lock order as the writers), so
    // the destination name check below cannot race an allocation.
    await lockNodeSiblingScope(tx, ownerId);
    // Lock both rows in id order: concurrent moves touching the
    // same pair serialise instead of deadlocking.
    const lockIds = newParentId === null ? [nodeId] : [nodeId, newParentId].sort();
    const locked = await tx
      .select({ id: nodes.id, deletedAt: nodes.deletedAt, name: nodes.name })
      .from(nodes)
      .where(and(inArray(nodes.id, lockIds), eq(nodes.ownerId, ownerId)))
      .orderBy(nodes.id)
      .for('update');
    const node = locked.find((row) => row.id === nodeId);
    if (!node || node.deletedAt !== null) return { moved: false, reason: 'not-found' } as const;
    if (newParentId !== null) {
      const parent = locked.find((row) => row.id === newParentId);
      if (!parent || parent.deletedAt !== null) {
        return { moved: false, reason: 'parent-not-found' } as const;
      }
      const ancestors = await listNodeAncestors(tx as unknown as Db, {
        ownerId,
        nodeId: newParentId,
      });
      if (ancestors.some((row) => row.id === nodeId)) {
        return { moved: false, reason: 'cycle' } as const;
      }
    }
    const destinationMatch =
      newParentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, newParentId);
    const [conflict] = await tx
      .select({ id: nodes.id })
      .from(nodes)
      .where(
        and(
          eq(nodes.ownerId, ownerId),
          destinationMatch,
          ne(nodes.id, nodeId),
          isNull(nodes.deletedAt),
          sql`lower(${nodes.name}) = lower(${node.name})`,
        ),
      )
      .limit(1);
    if (conflict) {
      return { moved: false, reason: 'name-conflict', conflictId: conflict.id } as const;
    }
    const [updated] = await tx
      .update(nodes)
      .set({ parentId: newParentId, updatedAt: now, version: sql`${nodes.version} + 1` })
      .where(and(eq(nodes.id, nodeId), eq(nodes.ownerId, ownerId), isNull(nodes.deletedAt)))
      .returning({ version: nodes.version });
    if (!updated) return { moved: false, reason: 'not-found' } as const;
    return { moved: true, version: updated.version } as const;
  });
}
