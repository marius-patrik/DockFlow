import {
  nodeComments,
  nodeTagAssignments,
  nodeTags,
} from '@dockflow/client/db/node-subtypes-schema';
import { nodes } from '@dockflow/client/db/nodes-schema';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { effectiveNodeShareRole } from './node-sharing';
import type { requireDb } from './procedure';

/**
 * Node comments + tags (database.md §1, PLAN row 13): the cross-kind
 * satellites FK to `nodes.id`, gated by the one permission check
 * every node surface shares — node owner, else the effective share
 * role inherited down the subtree (`node-sharing.ts`). Viewer reads,
 * commenter comments, editor tags; comment authors resolve/delete
 * their own, editors/owners moderate.
 */

type Db = ReturnType<typeof requireDb>;

export type NodeAccessRole = 'viewer' | 'commenter' | 'editor' | 'owner';

const ROLE_RANK: Record<NodeAccessRole, number> = {
  viewer: 1,
  commenter: 2,
  editor: 3,
  owner: 4,
};

export function roleAtLeast(role: NodeAccessRole | null, minimum: NodeAccessRole): boolean {
  return role !== null && ROLE_RANK[role] >= ROLE_RANK[minimum];
}

export interface AccessibleNode {
  id: string;
  ownerId: string;
  workspaceId: string;
  kind: string;
  name: string;
  role: NodeAccessRole;
}

/** The single node permission check: owner, else share role. */
export async function accessibleNode(
  db: Db,
  input: { userId: string; nodeId: string },
): Promise<AccessibleNode | null> {
  const [node] = await db
    .select({
      id: nodes.id,
      ownerId: nodes.ownerId,
      workspaceId: nodes.workspaceId,
      kind: nodes.kind,
      name: nodes.name,
    })
    .from(nodes)
    .where(and(eq(nodes.id, input.nodeId), isNull(nodes.deletedAt)))
    .limit(1);
  if (!node) return null;
  if (node.ownerId === input.userId) return { ...node, role: 'owner' };
  const shareRole = await effectiveNodeShareRole(db, {
    nodeId: input.nodeId,
    userId: input.userId,
  });
  return shareRole ? { ...node, role: shareRole } : null;
}

export async function listNodeComments(db: Db, nodeId: string) {
  return db
    .select()
    .from(nodeComments)
    .where(eq(nodeComments.nodeId, nodeId))
    .orderBy(asc(nodeComments.createdAt), asc(nodeComments.id));
}

export async function addNodeComment(
  db: Db,
  input: {
    node: AccessibleNode;
    authorId: string;
    authorName: string;
    body: string;
    quote?: string;
  },
) {
  const [row] = await db
    .insert(nodeComments)
    .values({
      nodeId: input.node.id,
      workspaceId: input.node.workspaceId,
      authorId: input.authorId,
      authorName: input.authorName,
      body: input.body,
      quote: input.quote ?? '',
      source: 'node',
    })
    .returning();
  return row;
}

export async function setNodeCommentResolved(
  db: Db,
  input: { commentId: string; nodeId: string; resolved: boolean },
) {
  const [row] = await db
    .update(nodeComments)
    .set({ resolvedAt: input.resolved ? new Date() : null, updatedAt: new Date() })
    .where(and(eq(nodeComments.id, input.commentId), eq(nodeComments.nodeId, input.nodeId)))
    .returning();
  return row ?? null;
}

export async function deleteNodeComment(db: Db, input: { commentId: string; nodeId: string }) {
  const deleted = await db
    .delete(nodeComments)
    .where(and(eq(nodeComments.id, input.commentId), eq(nodeComments.nodeId, input.nodeId)))
    .returning({ id: nodeComments.id });
  return deleted.length > 0;
}

export async function getNodeComment(db: Db, commentId: string) {
  const [row] = await db.select().from(nodeComments).where(eq(nodeComments.id, commentId)).limit(1);
  return row ?? null;
}

export async function listNodeTags(db: Db, nodeId: string) {
  return db
    .select({ id: nodeTags.id, name: nodeTags.name, workspaceId: nodeTags.workspaceId })
    .from(nodeTagAssignments)
    .innerJoin(nodeTags, eq(nodeTags.id, nodeTagAssignments.tagId))
    .where(eq(nodeTagAssignments.nodeId, nodeId))
    .orderBy(asc(nodeTags.name));
}

/** Assign by name (case-insensitive per workspace), creating the tag. */
export async function assignNodeTag(db: Db, input: { node: AccessibleNode; name: string }) {
  const name = input.name.trim();
  if (!name) throw new Error('node tag name must not be empty');
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(nodeTags)
      .where(
        and(
          eq(nodeTags.workspaceId, input.node.workspaceId),
          sql`lower(${nodeTags.name}) = lower(${name})`,
        ),
      )
      .limit(1);
    const tag =
      existing ??
      (
        await tx.insert(nodeTags).values({ workspaceId: input.node.workspaceId, name }).returning()
      )[0];
    if (!tag) throw new Error('node tag insert returned no row');
    await tx
      .insert(nodeTagAssignments)
      .values({ nodeId: input.node.id, tagId: tag.id, workspaceId: input.node.workspaceId })
      .onConflictDoNothing();
    return tag;
  });
}

export async function unassignNodeTag(db: Db, input: { nodeId: string; tagId: string }) {
  const deleted = await db
    .delete(nodeTagAssignments)
    .where(
      and(eq(nodeTagAssignments.nodeId, input.nodeId), eq(nodeTagAssignments.tagId, input.tagId)),
    )
    .returning({ tagId: nodeTagAssignments.tagId });
  return deleted.length > 0;
}
