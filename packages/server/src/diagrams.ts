import { diagrams } from '@dockflow/client/db/schema';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { decodeKeysetCursor } from './decode-keyset-cursor';
import { diagramsKeysetPage } from './diagrams-keyset-page';
import { syncNodeIdentity, trashedNodeSourceIds, trashNodeIdentity } from './nodes-writer';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';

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
  list: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (updated_at, id) desc (database.md
      // §22): no OFFSET, so concurrent updates cannot shift a
      // page. Malformed cursors fail closed, never restart at
      // page one. Diagrams carry their full code, so the default
      // page is smaller than text-only lists.
      const limit = input?.limit ?? 100;
      let cursor: { updatedAt: Date; id: number } | null = null;
      if (input?.cursor) {
        try {
          const decoded = decodeKeysetCursor(input.cursor);
          const id = Number(decoded.id);
          if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid pagination cursor');
          cursor = { updatedAt: new Date(decoded.createdAt), id };
        } catch {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
        }
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(diagrams)
        .where(
          and(
            eq(diagrams.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(diagrams.updatedAt, cursor.updatedAt),
                  and(eq(diagrams.updatedAt, cursor.updatedAt), lt(diagrams.id, cursor.id)),
                )
              : undefined,
          ),
        )
        .orderBy(desc(diagrams.updatedAt), desc(diagrams.id))
        .limit(limit + 1);
      const trashed = await trashedNodeSourceIds(db, {
        ownerId: ctx.session.user.id,
        kind: 'diagram',
        sourceIds: rows.map((row) => row.id),
      });
      const page = diagramsKeysetPage(rows, limit, trashed);
      return { items: page.items.map(toClient), nextCursor: page.nextCursor };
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
