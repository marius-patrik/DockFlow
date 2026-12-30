import { diagrams } from '@dockflow/client/db/schema';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { syncNodeIdentity, trashedNodeSourceIds, trashNodeIdentity } from './nodes-writer';
import { protectedProcedure, requireDb, t } from './procedure';

const MAX_CODE_BYTES = 512 * 1024;

const nameInput = z.string().trim().min(1).max(200);
const codeInput = z.string().refine((code) => Buffer.byteLength(code, 'utf8') <= MAX_CODE_BYTES, {
  message: 'Diagram code exceeds 512 KB',
});

function toClient(row: typeof diagrams.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Per-user Mermaid diagrams for the Mermaid panel. */
export const diagramsRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(diagrams)
      .where(eq(diagrams.userId, ctx.session.user.id))
      .orderBy(desc(diagrams.updatedAt), desc(diagrams.id));
    const trashed = await trashedNodeSourceIds(db, {
      ownerId: ctx.session.user.id,
      kind: 'diagram',
      sourceIds: rows.map((row) => row.id),
    });
    return rows.filter((row) => !trashed.has(row.id)).map(toClient);
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(diagrams)
        .where(and(eq(diagrams.id, input.id), eq(diagrams.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Diagram not found' });
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'diagram',
        sourceId: row.id,
        name: row.name,
      });
      return toClient(row);
    }),
  create: protectedProcedure
    .input(z.object({ name: nameInput, code: codeInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(diagrams)
        .values({ userId: ctx.session.user.id, name: input.name, code: input.code })
        .returning();
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'diagram',
        sourceId: row!.id,
        name: row!.name,
      });
      return toClient(row!);
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: nameInput.optional(),
        code: codeInput.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      if (input.baseUpdatedAt) {
        const [current] = await db
          .select({ updatedAt: diagrams.updatedAt })
          .from(diagrams)
          .where(and(eq(diagrams.id, input.id), eq(diagrams.userId, ctx.session.user.id)))
          .limit(1);
        assertWriteBaseCurrent(input.baseUpdatedAt, current?.updatedAt);
      }
      const [row] = await db
        .update(diagrams)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.code !== undefined ? { code: input.code } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(diagrams.id, input.id), eq(diagrams.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Diagram not found' });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select({ id: diagrams.id, name: diagrams.name })
        .from(diagrams)
        .where(and(eq(diagrams.id, input.id), eq(diagrams.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Diagram not found' });
      }
      // Delete = trash (database.md §11): source row survives for
      // restore; hard delete is the Trash dialog purge.
      await trashNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'diagram',
        sourceId: row.id,
        name: row.name,
      });
      return { deleted: true, trashed: true };
    }),
});
