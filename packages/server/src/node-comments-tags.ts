import { nodeComments, nodeTags, tags } from '@dockflow/client/db/schema';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { NodeAccessDb } from './node-access';

/**
 * Node comments + tags mechanism (database.md §1): row mechanics for
 * `node_comments`, `tags` and `node_tags`, all FK'd to `nodes.id`.
 * Authorization is the caller's single check
 * (`node-access.ts` `requireNodeCapability`); this module proves the
 * structural invariants the schema cannot spell alone — a reply's
 * parent lives on the same node, a tag applied to a node belongs to
 * the node's workspace, tag names are canonical before they reach
 * the live-name unique.
 */

export const NODE_COMMENT_BODY_MAX = 10_000;
export const TAG_NAME_MAX = 80;

/** Trimmed comment body, or a named refusal. */
export function normalizeCommentBody(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) throw new Error('comment body must not be empty');
  if (trimmed.length > NODE_COMMENT_BODY_MAX) {
    throw new Error(`comment body exceeds ${NODE_COMMENT_BODY_MAX} characters`);
  }
  return trimmed;
}

/** Canonical tag name: trimmed, lowercase, single-spaced. */
export function normalizeTagName(name: string): string {
  const canonical = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!canonical) throw new Error('tag name must not be empty');
  if (canonical.length > TAG_NAME_MAX) {
    throw new Error(`tag name exceeds ${TAG_NAME_MAX} characters`);
  }
  return canonical;
}

export function normalizeTagColor(color: string | null | undefined): string | null {
  if (color === null || color === undefined) return null;
  const trimmed = color.trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(trimmed)) throw new Error(`tag color must be #rrggbb, got: ${color}`);
  return trimmed;
}

export interface CreateNodeCommentInput {
  nodeId: string;
  workspaceId: string;
  authorId: string;
  body: string;
  parentCommentId?: string | null;
}

export async function createNodeComment(db: NodeAccessDb, input: CreateNodeCommentInput) {
  const body = normalizeCommentBody(input.body);
  if (input.parentCommentId) {
    const [parent] = await db
      .select({ id: nodeComments.id })
      .from(nodeComments)
      .where(
        and(
          eq(nodeComments.id, input.parentCommentId),
          eq(nodeComments.nodeId, input.nodeId),
          isNull(nodeComments.deletedAt),
        ),
      )
      .limit(1);
    if (!parent) throw new Error('parent comment not found on this node');
  }
  const [row] = await db
    .insert(nodeComments)
    .values({
      nodeId: input.nodeId,
      workspaceId: input.workspaceId,
      authorId: input.authorId,
      parentCommentId: input.parentCommentId ?? null,
      body,
    })
    .returning();
  if (!row) throw new Error('node comment insert returned nothing');
  return row;
}

/** One node's live thread, oldest first (creation order is thread order). */
export async function listNodeComments(db: NodeAccessDb, nodeId: string) {
  return db
    .select()
    .from(nodeComments)
    .where(and(eq(nodeComments.nodeId, nodeId), isNull(nodeComments.deletedAt)))
    .orderBy(asc(nodeComments.createdAt), asc(nodeComments.id));
}

/** Author-only edit of a live comment on the named node. */
export async function editNodeComment(
  db: NodeAccessDb,
  input: { commentId: string; nodeId: string; authorId: string; body: string },
) {
  const [row] = await db
    .update(nodeComments)
    .set({ body: normalizeCommentBody(input.body), updatedAt: new Date() })
    .where(
      and(
        eq(nodeComments.id, input.commentId),
        eq(nodeComments.nodeId, input.nodeId),
        eq(nodeComments.authorId, input.authorId),
        isNull(nodeComments.deletedAt),
      ),
    )
    .returning();
  return row ?? null;
}

/**
 * Soft-delete a comment: the author always may; an editor-or-above
 * capability (`moderate`) may remove anyone's. The row stays so
 * replies keep their parent and the thread keeps its shape.
 */
export async function deleteNodeComment(
  db: NodeAccessDb,
  input: { commentId: string; nodeId: string; userId: string; moderate: boolean },
): Promise<boolean> {
  const rows = await db
    .update(nodeComments)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(nodeComments.id, input.commentId),
        eq(nodeComments.nodeId, input.nodeId),
        isNull(nodeComments.deletedAt),
        input.moderate ? undefined : eq(nodeComments.authorId, input.userId),
      ),
    )
    .returning({ id: nodeComments.id });
  return rows.length > 0;
}

/** Resolve or reopen a review thread root/comment. */
export async function setNodeCommentResolved(
  db: NodeAccessDb,
  input: { commentId: string; nodeId: string; userId: string; resolved: boolean },
) {
  const [row] = await db
    .update(nodeComments)
    .set({
      resolvedAt: input.resolved ? new Date() : null,
      resolvedBy: input.resolved ? input.userId : null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(nodeComments.id, input.commentId),
        eq(nodeComments.nodeId, input.nodeId),
        isNull(nodeComments.deletedAt),
      ),
    )
    .returning();
  return row ?? null;
}

/**
 * Get-or-create the workspace's live tag by canonical name. The
 * partial live-name unique is the conflict target (predicate repeated
 * at the call site, §11), so concurrent ensures converge on one row.
 */
export async function ensureTag(
  db: NodeAccessDb,
  input: { workspaceId: string; name: string; color?: string | null; createdBy: string },
) {
  const name = normalizeTagName(input.name);
  const color = normalizeTagColor(input.color);
  const [row] = await db
    .insert(tags)
    .values({ workspaceId: input.workspaceId, name, color, createdBy: input.createdBy })
    .onConflictDoUpdate({
      target: [tags.workspaceId, tags.name],
      targetWhere: sql`${tags.deletedAt} is null`,
      set: { color: color ?? sql`${tags.color}`, updatedAt: new Date() },
    })
    .returning();
  if (!row) throw new Error('tag ensure returned nothing');
  return row;
}

/**
 * Apply a tag to a node. The tag must be live and in the node's
 * workspace — a foreign-workspace tag id applies nothing.
 */
export async function tagNode(
  db: NodeAccessDb,
  input: { nodeId: string; workspaceId: string; tagId: string; addedBy: string },
) {
  const [tag] = await db
    .select({ id: tags.id })
    .from(tags)
    .where(
      and(
        eq(tags.id, input.tagId),
        eq(tags.workspaceId, input.workspaceId),
        isNull(tags.deletedAt),
      ),
    )
    .limit(1);
  if (!tag) throw new Error('tag not found in this workspace');
  const [row] = await db
    .insert(nodeTags)
    .values({
      nodeId: input.nodeId,
      tagId: input.tagId,
      workspaceId: input.workspaceId,
      addedBy: input.addedBy,
    })
    .onConflictDoNothing()
    .returning();
  return row ?? null;
}

export async function untagNode(
  db: NodeAccessDb,
  input: { nodeId: string; workspaceId: string; tagId: string },
): Promise<boolean> {
  const rows = await db
    .delete(nodeTags)
    .where(
      and(
        eq(nodeTags.nodeId, input.nodeId),
        eq(nodeTags.tagId, input.tagId),
        eq(nodeTags.workspaceId, input.workspaceId),
      ),
    )
    .returning({ tagId: nodeTags.tagId });
  return rows.length > 0;
}

/** Live tags on one node, name-ordered. */
export async function listNodeTags(db: NodeAccessDb, nodeId: string) {
  return db
    .select({
      id: tags.id,
      name: tags.name,
      color: tags.color,
      addedBy: nodeTags.addedBy,
      createdAt: nodeTags.createdAt,
    })
    .from(nodeTags)
    .innerJoin(tags, eq(tags.id, nodeTags.tagId))
    .where(and(eq(nodeTags.nodeId, nodeId), isNull(tags.deletedAt)))
    .orderBy(asc(tags.name));
}

/** Live tag definitions in a workspace with live node counts. */
export async function listWorkspaceTags(db: NodeAccessDb, workspaceId: string) {
  return db
    .select({
      id: tags.id,
      name: tags.name,
      color: tags.color,
      nodeCount: sql<number>`count(${nodeTags.nodeId})::int`,
    })
    .from(tags)
    .leftJoin(nodeTags, eq(nodeTags.tagId, tags.id))
    .where(and(eq(tags.workspaceId, workspaceId), isNull(tags.deletedAt)))
    .groupBy(tags.id, tags.name, tags.color)
    .orderBy(asc(tags.name));
}

/** Soft-delete a tag definition; its node joins stop listing at once. */
export async function deleteTag(
  db: NodeAccessDb,
  input: { tagId: string; workspaceId: string },
): Promise<boolean> {
  const rows = await db
    .update(tags)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(tags.id, input.tagId),
        eq(tags.workspaceId, input.workspaceId),
        isNull(tags.deletedAt),
      ),
    )
    .returning({ id: tags.id });
  return rows.length > 0;
}
