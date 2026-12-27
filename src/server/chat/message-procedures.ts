import { TRPCError } from '@trpc/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { chatMessages } from '../../db/schema';
import { protectedProcedure, requireDb, t } from '../procedure';
import { partsInput, roleInput } from './chat-inputs';
import { ownedConversation } from './owned-conversation';
import { touchConversation } from './touch-conversation';

export const messagesRouter = t.router({
  list: protectedProcedure
    .input(z.object({ conversationId: z.number().int() }))
    .query(async ({ ctx, input }) => {
      await ownedConversation(ctx.session.user.id, input.conversationId);
      const db = requireDb();
      const rows = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.conversationId, input.conversationId))
        .orderBy(asc(chatMessages.id));
      return rows.map((row) => ({
        id: row.id,
        role: row.role,
        parts: row.parts as unknown,
        createdAt: row.createdAt.toISOString(),
      }));
    }),

  append: protectedProcedure
    .input(
      z.object({
        conversationId: z.number().int(),
        role: roleInput,
        parts: partsInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const conversation = await ownedConversation(ctx.session.user.id, input.conversationId);
      const db = requireDb();
      const [row] = await db
        .insert(chatMessages)
        .values({
          conversationId: input.conversationId,
          role: input.role,
          parts: input.parts ?? [],
        })
        .returning({ id: chatMessages.id });
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      await touchConversation(conversation, input.role, input.parts);
      return { id: row.id };
    }),

  /** Replace the whole message list (edit / regenerate sync from the UI). */
  replace: protectedProcedure
    .input(
      z.object({
        conversationId: z.number().int(),
        messages: z.array(z.object({ role: roleInput, parts: partsInput })).max(1000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const conversation = await ownedConversation(ctx.session.user.id, input.conversationId);
      const db = requireDb();
      await db.transaction(async (tx) => {
        await tx.delete(chatMessages).where(eq(chatMessages.conversationId, input.conversationId));
        if (input.messages.length > 0) {
          await tx.insert(chatMessages).values(
            input.messages.map((message) => ({
              conversationId: input.conversationId,
              role: message.role,
              parts: message.parts ?? [],
            })),
          );
        }
      });
      const firstUser = input.messages.find((message) => message.role === 'user');
      await touchConversation(conversation, firstUser ? 'user' : '', firstUser?.parts);
      return { count: input.messages.length };
    }),
});
