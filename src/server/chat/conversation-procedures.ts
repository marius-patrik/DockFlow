import { TRPCError } from '@trpc/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { conversations } from '../../db/schema';
import { protectedProcedure, requireDb, t } from '../procedure';
import { ownedConversation } from './owned-conversation';
import { serializeConversation } from './serialize-conversation';

export const conversationsRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.userId, ctx.session.user.id))
      .orderBy(desc(conversations.updatedAt), desc(conversations.id));
    return rows.map(serializeConversation);
  }),

  create: protectedProcedure
    .input(
      z
        .object({
          title: z.string().max(200).optional(),
          model: z.string().max(200).nullable().optional(),
          kind: z.enum(['chat', 'acp', 'assistant']).optional(),
          agentId: z.string().max(100).nullable().optional(),
        })
        .optional(),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(conversations)
        .values({
          userId: ctx.session.user.id,
          title: input?.title ?? '',
          model: input?.model ?? null,
          kind: input?.kind ?? 'chat',
          agentId: input?.agentId ?? null,
        })
        .returning();
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      return serializeConversation(row);
    }),

  rename: protectedProcedure
    .input(z.object({ id: z.number().int(), title: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      await ownedConversation(ctx.session.user.id, input.id);
      const db = requireDb();
      const [row] = await db
        .update(conversations)
        .set({ title: input.title, updatedAt: new Date() })
        .where(eq(conversations.id, input.id))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
      return serializeConversation(row);
    }),

  setArchived: protectedProcedure
    .input(z.object({ id: z.number().int(), archived: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const owned = await ownedConversation(ctx.session.user.id, input.id);
      if (owned.kind === 'assistant' || owned.kind === 'percy') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'The pinned Assistant conversation cannot be archived',
        });
      }
      const db = requireDb();
      const [row] = await db
        .update(conversations)
        .set({ archivedAt: input.archived ? new Date() : null, updatedAt: new Date() })
        .where(eq(conversations.id, input.id))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
      return serializeConversation(row);
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      await ownedConversation(ctx.session.user.id, input.id);
      const db = requireDb();
      await db.delete(conversations).where(eq(conversations.id, input.id));
      return { id: input.id };
    }),
});
