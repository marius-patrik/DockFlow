import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { nodes } from '../db/nodes-schema';
import { workspaceMembers } from '../db/workspace-schema';
import { protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { listNodeVersions } from './list-node-versions';
import { pruneNodeVersions } from './prune-node-versions';
import { restoreDocVersion } from './restore-doc-version';
import { restoreFileVersion } from './restore-file-version';

/**
 * User-facing version history API (database.md §10): list, restore
 * (as a new version) and explicit prune for `doc_versions` and
 * `file_versions` on one node. Every procedure auto-projects as an
 * MCP tool. Authorization is owner-or-workspace-member, fail-closed
 * as NOT_FOUND so a foreign node id reveals nothing; prune is
 * owner/admin only because it hard-deletes history.
 */

const kindInput = z.enum(['doc', 'file']);
const nodeInput = z.object({ kind: kindInput, nodeId: z.string().uuid() });

type Db = ReturnType<typeof requireDb>;

async function authorizeVersionNode(db: Db, userId: string, nodeId: string, write: boolean) {
  const [node] = await db
    .select({ id: nodes.id, ownerId: nodes.ownerId, workspaceId: nodes.workspaceId })
    .from(nodes)
    .where(eq(nodes.id, nodeId))
    .limit(1);
  if (!node || !node.workspaceId) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Node not found' });
  }
  if (node.ownerId === userId) return { nodeId: node.id, workspaceId: node.workspaceId };
  const [member] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(
      and(eq(workspaceMembers.workspaceId, node.workspaceId), eq(workspaceMembers.userId, userId)),
    )
    .limit(1);
  if (!member || (write && member.role === 'member')) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Node not found' });
  }
  return { nodeId: node.id, workspaceId: node.workspaceId };
}

export const versionHistoryProcedures = t.router({
  list: protectedProcedure
    .input(
      nodeInput.extend({
        limit: z.number().int().min(1).max(200).default(50),
        beforeVersionNo: z.number().int().min(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const scope = await authorizeVersionNode(db, ctx.session.user.id, input.nodeId, false);
      return db.transaction((tx) =>
        listNodeVersions(tx, {
          kind: input.kind,
          ...scope,
          limit: input.limit,
          beforeVersionNo: input.beforeVersionNo,
        }),
      );
    }),
  restore: protectedProcedure
    .input(nodeInput.extend({ versionNo: z.number().int().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const scope = await authorizeVersionNode(db, ctx.session.user.id, input.nodeId, false);
      try {
        if (input.kind === 'doc') {
          const restored = await db.transaction((tx) =>
            restoreDocVersion(tx, {
              ...scope,
              actorId: ctx.session.user.id,
              versionNo: input.versionNo,
            }),
          );
          return { ...restored, blobSha: null };
        }
        const restored = await db.transaction((tx) =>
          restoreFileVersion(tx, {
            ...scope,
            actorId: ctx.session.user.id,
            versionNo: input.versionNo,
            requestId: ctx.requestId ?? null,
          }),
        );
        return { ...restored, payload: null };
      } catch (error) {
        if (error instanceof Error && /not found|payload pruned/.test(error.message)) {
          throw new TRPCError({ code: 'NOT_FOUND', message: error.message });
        }
        throw error;
      }
    }),
  prune: protectedProcedure
    .input(nodeInput.extend({ keepLatestUnnamed: z.number().int().min(0).max(1000).default(20) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const scope = await authorizeVersionNode(db, ctx.session.user.id, input.nodeId, true);
      return db.transaction((tx) =>
        pruneNodeVersions(tx, {
          kind: input.kind,
          ...scope,
          actorId: ctx.session.user.id,
          keepLatestUnnamed: input.keepLatestUnnamed,
          requestId: ctx.requestId ?? null,
        }),
      );
    }),
});
