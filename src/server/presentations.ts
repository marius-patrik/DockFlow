import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { presentations } from '../db/schema';
import { type SlideDeck, slideDeckSchema } from '../lib/slide-model';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { protectedProcedure, requireDb, t } from './procedure';
import { exportDeckToPptx, importPptxToDeck } from './slide-pptx';

const MAX_PPTX_BYTES = 64 * 1024 * 1024;
const nameInput = z.string().trim().min(1).max(300);

function toClient(row: typeof presentations.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    deck: slideDeckSchema.parse(row.deck),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Slide presentations. Every procedure is an MCP tool automatically. */
export const presentationsRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select({
        id: presentations.id,
        name: presentations.name,
        createdAt: presentations.createdAt,
        updatedAt: presentations.updatedAt,
      })
      .from(presentations)
      .where(eq(presentations.userId, ctx.session.user.id))
      .orderBy(desc(presentations.updatedAt));
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      return toClient(row);
    }),
  create: protectedProcedure
    .input(z.object({ name: nameInput, deck: slideDeckSchema }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: input.name, deck: input.deck })
        .returning();
      return toClient(row);
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: nameInput.optional(),
        deck: slideDeckSchema.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      if (input.baseUpdatedAt) {
        const [current] = await db
          .select({ updatedAt: presentations.updatedAt })
          .from(presentations)
          .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
          .limit(1);
        assertWriteBaseCurrent(input.baseUpdatedAt, current?.updatedAt);
      }
      const [row] = await db
        .update(presentations)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.deck !== undefined ? { deck: input.deck } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const deleted = await db
        .delete(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning({ id: presentations.id });
      if (deleted.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      }
      return { deleted: true };
    }),
  exportPptx: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .mutation(async ({ input }) => {
      const bytes = await exportDeckToPptx(input.deck);
      return {
        filename: `${input.deck.title.replace(/[^\w -]+/g, '').trim() || 'presentation'}.pptx`,
        dataBase64: bytes.toString('base64'),
        bytes: bytes.length,
      };
    }),
  importPptx: protectedProcedure
    .input(
      z.object({
        filename: z.string().max(300),
        dataBase64: z.string().max(Math.ceil(MAX_PPTX_BYTES * 1.4)),
        save: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bytes = decodeBase64WithCap(input.dataBase64, MAX_PPTX_BYTES);
      let deck: SlideDeck;
      try {
        deck = await importPptxToDeck(bytes, input.filename);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Could not parse .pptx',
        });
      }
      if (!input.save) return { deck, presentation: null };
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: deck.title, deck })
        .returning();
      return { deck, presentation: toClient(row) };
    }),
});
