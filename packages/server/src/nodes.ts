import { nodes } from '@dockflow/client/db/schema';
import { TRPCError } from '@trpc/server';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { keysetPage } from './keyset-page';
import {
  accessibleNode,
  addNodeComment,
  assignNodeTag,
  deleteNodeComment,
  getNodeComment,
  listNodeComments,
  listNodeTags,
  type NodeAccessRole,
  roleAtLeast,
  setNodeCommentResolved,
  unassignNodeTag,
} from './node-comments-tags';
import {
  createShareLink,
  effectiveNodeShareRole,
  grantNodeShare,
  listNodeShares,
  listShareLinks,
  resolveShareLink,
  revokeNodeShare,
  revokeShareLink,
} from './node-sharing';
import {
  listTrashedNodes,
  nodeTrashRetentionDays,
  purgeAllTrashedNodes,
  purgeTrashedNode,
  restoreNode,
  trashNode,
} from './node-trash';
import { protectedProcedure, publicProcedure, requireDb, t } from './procedure';
import { requireKeysetCursor } from './require-keyset-cursor';

/**
 * Node trash API (database.md §11): the trash bin every file-like
 * kind registered in `nodes` shares. Owner-scoped throughout —
 * a foreign node id trashes, restores and purges nothing. Restore
 * returns its named result (including the `name-conflict` refusal)
 * instead of throwing, so the client surfaces the conflict as a
 * real, readable error. `purge`/`purgeAll` are delete-forever and
 * carry the MCP destructive-tool confirmation by name.
 *
 * Sharing (database.md §1): the node owner grants `node_shares`
 * (user/workspace subject, viewer/commenter/editor/owner, optional
 * expiry) and mints hashed-token `share_links` (never owner); a
 * presented link token resolves publicly to its node + role, the
 * CAD `openLink` shape. Effective share role inherits down the
 * subtree (`node-sharing.ts`).
 */

async function ownedNode(userId: string, nodeId: string) {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(nodes)
    .where(and(eq(nodes.id, nodeId), eq(nodes.ownerId, userId), isNull(nodes.deletedAt)))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Node not found' });
  return row;
}
async function requireNodeRole(
  db: ReturnType<typeof requireDb>,
  userId: string,
  nodeId: string,
  minimum: NodeAccessRole,
) {
  const node = await accessibleNode(db, { userId, nodeId });
  if (!node) throw new TRPCError({ code: 'NOT_FOUND', message: 'Node not found' });
  if (!roleAtLeast(node.role, minimum))
    throw new TRPCError({ code: 'FORBIDDEN', message: `Node ${minimum} role required` });
  return node;
}

function serializeNodeComment(row: {
  id: string;
  nodeId: string;
  authorId: string | null;
  authorName: string;
  body: string;
  quote: string;
  source: string;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    nodeId: row.nodeId,
    authorId: row.authorId,
    authorName: row.authorName,
    body: row.body,
    quote: row.quote,
    source: row.source,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const nodesRouter = t.router({
  trashList: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const limit = input?.limit ?? 50;
      const cursor = requireKeysetCursor(input?.cursor);
      const probed = await listTrashedNodes(db, {
        ownerId: ctx.session.user.id,
        limit: limit + 1,
        cursor: cursor ? { deletedAt: new Date(cursor.createdAt), id: cursor.id } : null,
      });
      const page = keysetPage(probed, limit, (item) => ({
        createdAt: item.deletedAt.toISOString(),
        id: item.id,
      }));
      return {
        retentionDays: nodeTrashRetentionDays(),
        nextCursor: page.nextCursor,
        items: page.items.map((item) => ({
          id: item.id,
          kind: item.kind,
          name: item.name,
          parentId: item.parentId,
          version: item.version,
          deletedAt: item.deletedAt.toISOString(),
          updatedAt: item.updatedAt.toISOString(),
        })),
      };
    }),
  trash: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return {
        trashed: await trashNode(db, { ownerId: ctx.session.user.id, nodeId: input.nodeId }),
      };
    }),
  restore: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return restoreNode(db, { ownerId: ctx.session.user.id, nodeId: input.nodeId });
    }),
  purge: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return purgeTrashedNode(db, { ownerId: ctx.session.user.id, nodeId: input.nodeId });
    }),
  purgeAll: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    return purgeAllTrashedNodes(db, { ownerId: ctx.session.user.id });
  }),

  shares: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await ownedNode(ctx.session.user.id, input.nodeId);
      const db = requireDb();
      const rows = await listNodeShares(db, input.nodeId);
      return rows.map((row) => ({
        id: row.id,
        nodeId: row.nodeId,
        subjectUserId: row.subjectUserId,
        subjectWorkspaceId: row.subjectWorkspaceId,
        role: row.role,
        expiresAt: row.expiresAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      }));
    }),
  grantShare: protectedProcedure
    .input(
      z.object({
        nodeId: z.string().uuid(),
        subjectUserId: z.string().min(1).max(200).optional(),
        subjectWorkspaceId: z.string().uuid().optional(),
        role: z.enum(['viewer', 'commenter', 'editor', 'owner']),
        expiresAt: z.string().datetime().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const node = await ownedNode(ctx.session.user.id, input.nodeId);
      if (Boolean(input.subjectUserId) === Boolean(input.subjectWorkspaceId)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Share needs exactly one subject (user or workspace)',
        });
      }
      const db = requireDb();
      const row = await grantNodeShare(db, {
        nodeId: node.id,
        workspaceId: node.workspaceId,
        subjectUserId: input.subjectUserId,
        subjectWorkspaceId: input.subjectWorkspaceId,
        role: input.role,
        grantedBy: ctx.session.user.id,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      });
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      return { id: row.id, role: row.role };
    }),
  revokeShare: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid(), shareId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const node = await ownedNode(ctx.session.user.id, input.nodeId);
      const db = requireDb();
      return {
        revoked: await revokeNodeShare(db, {
          shareId: input.shareId,
          workspaceId: node.workspaceId,
        }),
      };
    }),
  shareRole: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      return {
        role: await effectiveNodeShareRole(db, {
          nodeId: input.nodeId,
          userId: ctx.session.user.id,
        }),
      };
    }),
  shareLinks: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await ownedNode(ctx.session.user.id, input.nodeId);
      const db = requireDb();
      const rows = await listShareLinks(db, input.nodeId);
      return rows.map((row) => ({
        id: row.id,
        nodeId: row.nodeId,
        role: row.role,
        expiresAt: row.expiresAt.toISOString(),
        lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      }));
    }),
  createShareLink: protectedProcedure
    .input(
      z.object({
        nodeId: z.string().uuid(),
        role: z.enum(['viewer', 'commenter', 'editor']),
        expiresAt: z.string().datetime(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const node = await ownedNode(ctx.session.user.id, input.nodeId);
      const db = requireDb();
      try {
        const { link, token } = await createShareLink(db, {
          nodeId: node.id,
          workspaceId: node.workspaceId,
          role: input.role,
          createdBy: ctx.session.user.id,
          expiresAt: new Date(input.expiresAt),
        });
        // Plaintext token returned exactly once; only its hash is stored.
        return { id: link.id, role: link.role, token, expiresAt: link.expiresAt.toISOString() };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'share link refused',
        });
      }
    }),
  revokeShareLink: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid(), linkId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const node = await ownedNode(ctx.session.user.id, input.nodeId);
      const db = requireDb();
      return {
        revoked: await revokeShareLink(db, {
          linkId: input.linkId,
          workspaceId: node.workspaceId,
        }),
      };
    }),
  // Comments + tags (row 13): FK to nodes.id, one permission check
  // (owner, else effective share role) for every node kind.
  comments: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      await requireNodeRole(db, ctx.session.user.id, input.nodeId, 'viewer');
      const rows = await listNodeComments(db, input.nodeId);
      return rows.map(serializeNodeComment);
    }),
  addComment: protectedProcedure
    .input(
      z.object({
        nodeId: z.string().uuid(),
        body: z.string().trim().min(1).max(10_000),
        quote: z.string().max(2000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const node = await requireNodeRole(db, ctx.session.user.id, input.nodeId, 'commenter');
      const row = await addNodeComment(db, {
        node,
        authorId: ctx.session.user.id,
        authorName: ctx.session.user.name ?? '',
        body: input.body,
        ...(input.quote ? { quote: input.quote } : {}),
      });
      return serializeNodeComment(row!);
    }),
  resolveComment: protectedProcedure
    .input(
      z.object({
        nodeId: z.string().uuid(),
        commentId: z.string().uuid(),
        resolved: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const node = await requireNodeRole(db, ctx.session.user.id, input.nodeId, 'viewer');
      const comment = await getNodeComment(db, input.commentId);
      if (!comment || comment.nodeId !== input.nodeId)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      if (comment.authorId !== ctx.session.user.id && !roleAtLeast(node.role, 'editor'))
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Comment resolve refused' });
      const row = await setNodeCommentResolved(db, input);
      return serializeNodeComment(row!);
    }),
  deleteComment: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid(), commentId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const node = await requireNodeRole(db, ctx.session.user.id, input.nodeId, 'viewer');
      const comment = await getNodeComment(db, input.commentId);
      if (!comment || comment.nodeId !== input.nodeId)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      if (comment.authorId !== ctx.session.user.id && !roleAtLeast(node.role, 'editor'))
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Comment delete refused' });
      return { deleted: await deleteNodeComment(db, input) };
    }),
  tags: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      await requireNodeRole(db, ctx.session.user.id, input.nodeId, 'viewer');
      return listNodeTags(db, input.nodeId);
    }),
  assignTag: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid(), name: z.string().trim().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const node = await requireNodeRole(db, ctx.session.user.id, input.nodeId, 'editor');
      const tag = await assignNodeTag(db, { node, name: input.name });
      return { id: tag.id, name: tag.name, workspaceId: tag.workspaceId };
    }),
  unassignTag: protectedProcedure
    .input(z.object({ nodeId: z.string().uuid(), tagId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await requireNodeRole(db, ctx.session.user.id, input.nodeId, 'editor');
      return { removed: await unassignNodeTag(db, input) };
    }),
  /** Guest link resolution: token in, node + role out; nothing else. */
  resolveShareLink: publicProcedure
    .input(z.object({ token: z.string().min(1).max(500) }))
    .query(async ({ input }) => {
      const db = requireDb();
      const resolved = await resolveShareLink(db, input.token);
      if (!resolved) throw new TRPCError({ code: 'NOT_FOUND', message: 'Link not found' });
      return {
        nodeId: resolved.nodeId,
        role: resolved.role,
        expiresAt: resolved.expiresAt.toISOString(),
      };
    }),
});
