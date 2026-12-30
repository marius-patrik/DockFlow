import { z } from 'zod';
import {
  listTrashedNodes,
  nodeTrashRetentionDays,
  purgeAllTrashedNodes,
  purgeTrashedNode,
  restoreNode,
  trashNode,
} from './node-trash';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Node trash API (database.md §11): the trash bin every file-like
 * kind registered in `nodes` shares. Owner-scoped throughout —
 * a foreign node id trashes, restores and purges nothing. Restore
 * returns its named result (including the `name-conflict` refusal)
 * instead of throwing, so the client surfaces the conflict as a
 * real, readable error. `purge`/`purgeAll` are delete-forever and
 * carry the MCP destructive-tool confirmation by name.
 */
export const nodesRouter = t.router({
  trashList: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const items = await listTrashedNodes(db, { ownerId: ctx.session.user.id });
    return {
      retentionDays: nodeTrashRetentionDays(),
      items: items.map((item) => ({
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
});
