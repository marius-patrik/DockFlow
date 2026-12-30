import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { creatorKeysetPage } from './creator-keyset-page';
import { CREATOR_PAGE_DEFAULT, creatorListInput } from './creator-list-input';
import { creatorListWhere } from './creator-list-where';
import { diagrams } from './db/schema';
import { decodeCreatorCursor } from './decode-creator-cursor';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { syncNodeIdentity } from './sync-node-identity';
import { trashNodeIdentity } from './trash-node-identity';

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
  // Keyset page (§22): (updated_at, id) desc, trashed
  // identity rows anti-joined in SQL before paging,
  // { items, nextCursor }; the panel walks every page.
  list: protectedProcedure.input(creatorListInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    const limit = input?.limit ?? CREATOR_PAGE_DEFAULT;
    const rows = await db
      .select()
      .from(diagrams)
      .where(
        creatorListWhere({
          userId: diagrams.userId,
          updatedAt: diagrams.updatedAt,
          id: diagrams.id,
          ownerId: ctx.session.user.id,
          kind: 'diagram',
          cursor: decodeCreatorCursor(input?.cursor),
        }),
      )
      .orderBy(desc(diagrams.updatedAt), desc(diagrams.id))
      .limit(limit + 1);
    const page = creatorKeysetPage(rows, limit);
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
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'diagram',
        sourceId: row.id,
        name: row.name,
      });
      return toClient(row);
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
