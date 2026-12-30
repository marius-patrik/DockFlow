import { nodes } from '@dockflow/client/db/nodes-schema';
import { userSettings } from '@dockflow/client/db/schema';
import { workspaceMembers } from '@dockflow/client/db/workspace-schema';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { compactDocNode } from './compact-doc-node';
import { docSnapshotStatus } from './doc-snapshot-status';
import { loadDocSnapshotTail } from './load-doc-snapshot-tail';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { resolveDocSnapshotPolicy } from './resolve-doc-snapshot-policy';

/**
 * Document snapshot/compaction API (database.md §22): status, load
 * (snapshot + tail) and compact for one document node. Every
 * procedure auto-projects as an MCP tool. Authorization is
 * owner-or-workspace-member, fail-closed as NOT_FOUND so a foreign
 * node id reveals nothing; compaction thresholds come from the
 * caller's settings (`database.docSnapshot*`).
 */

const nodeInput = z.object({ nodeId: z.string().uuid() });

type Db = ReturnType<typeof requireDb>;

async function authorizeDocNode(db: Db, userId: string, nodeId: string) {
  const [node] = await db
    .select({ id: nodes.id, ownerId: nodes.ownerId, workspaceId: nodes.workspaceId })
    .from(nodes)
    .where(eq(nodes.id, nodeId))
    .limit(1);
  if (!node || !node.workspaceId) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Document not found' });
  }
  if (node.ownerId === userId) return { nodeId: node.id, workspaceId: node.workspaceId };
  const [member] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(
      and(eq(workspaceMembers.workspaceId, node.workspaceId), eq(workspaceMembers.userId, userId)),
    )
    .limit(1);
  if (!member) throw new TRPCError({ code: 'NOT_FOUND', message: 'Document not found' });
  return { nodeId: node.id, workspaceId: node.workspaceId };
}

export async function docSnapshotPolicyForUser(db: Db, userId: string) {
  const [row] = await db
    .select({ data: userSettings.data })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);
  return resolveDocSnapshotPolicy(row?.data as Record<string, unknown> | undefined);
}

export const documentSnapshotProcedures = t.router({
  status: protectedProcedure.input(nodeInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    const scope = await authorizeDocNode(db, ctx.session.user.id, input.nodeId);
    const [status, policy] = await Promise.all([
      db.transaction((tx) => docSnapshotStatus(tx, scope.nodeId)),
      docSnapshotPolicyForUser(db, ctx.session.user.id),
    ]);
    return { ...status, policy };
  }),
  load: protectedProcedure
    .input(nodeInput.extend({ tailLimit: z.number().int().min(1).max(500).default(100) }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const scope = await authorizeDocNode(db, ctx.session.user.id, input.nodeId);
      return db.transaction((tx) =>
        loadDocSnapshotTail(tx, { nodeId: scope.nodeId, tailLimit: input.tailLimit }),
      );
    }),
  compact: protectedProcedure.input(nodeInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const scope = await authorizeDocNode(db, ctx.session.user.id, input.nodeId);
    const policy = await docSnapshotPolicyForUser(db, ctx.session.user.id);
    return db.transaction((tx) =>
      compactDocNode(tx, {
        nodeId: scope.nodeId,
        workspaceId: scope.workspaceId,
        actorId: ctx.session.user.id,
        policy,
        force: true,
      }),
    );
  }),
});
