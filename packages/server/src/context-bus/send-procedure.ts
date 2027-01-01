import type { ContextItem } from '@dockflow/client/lib/context-bus-core';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { promptAcpSession, startAcpSession } from '../acp';
import { ensureConversationParticipant } from '../conversation-participants';
import { conversations } from '../db/schema';
import { isAssistantOwner } from '../is-assistant-owner';
import { protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { appendContextUserMessage } from './append-context-user-message';
import { contextItemsInput } from './context-item-input';
import { ownedConversation } from './owned-conversation';
import { prepareContextItems } from './prepare-context-items';

export const sendContextProcedure = protectedProcedure
  .input(
    z.object({
      destination: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('assistant'), conversationId: z.number().int().optional() }),
        z.object({
          kind: z.literal('acp'),
          conversationId: z.number().int().optional(),
          agentId: z.string().max(100).optional(),
          sessionId: z.string().max(200).optional(),
        }),
        z.object({
          kind: z.literal('agent'),
          conversationId: z.number().int().optional(),
          model: z.string().max(200).optional(),
        }),
      ]),
      message: z.string().max(100_000),
      items: contextItemsInput,
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const user = ctx.session.user;
    const { items, rendered } = await prepareContextItems(user.id, input.items as ContextItem[]);
    const text = rendered ? `${input.message}\n\n${rendered}` : input.message;
    const db = requireDb();

    let conversationId = input.destination.conversationId;
    if (conversationId) {
      await ownedConversation(user.id, conversationId);
    } else {
      const kind = input.destination.kind;
      const [row] = await db
        .insert(conversations)
        .values({
          userId: user.id,
          title: kind === 'assistant' ? 'Assistant' : '',
          kind,
          agentId: kind === 'acp' ? (input.destination.agentId ?? null) : null,
          model: kind === 'agent' ? (input.destination.model ?? null) : null,
        })
        .returning({ id: conversations.id, workspaceId: conversations.workspaceId });
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      await ensureConversationParticipant(db, {
        conversationId: row.id,
        userId: user.id,
        workspaceId: row.workspaceId,
        role: 'owner',
      });
      conversationId = row.id;
    }

    if (input.destination.kind === 'assistant') {
      if (!(await isAssistantOwner(user))) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'destination-unavailable: Assistant is owner-only',
        });
      }
      const messageId = await appendContextUserMessage(
        conversationId,
        user.id,
        input.message,
        rendered,
        items,
      );
      // Direct API: the persisted user message is the queue entry; the
      // assistant answers via assistant.pending / assistant.reply over
      // MCP, and the panel polls after this seq cursor.
      const [row] = await db
        .select({ lastSeq: conversations.lastSeq })
        .from(conversations)
        .where(eq(conversations.id, conversationId))
        .limit(1);
      return { conversationId, messageId, assistantAfterSeq: row?.lastSeq ?? 0, rendered };
    }

    if (input.destination.kind === 'acp') {
      const messageId = await appendContextUserMessage(
        conversationId,
        user.id,
        input.message,
        rendered,
        items,
      );
      let sessionId = input.destination.sessionId;
      if (!sessionId) {
        if (!input.destination.agentId) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'destination-unavailable: ACP agent required',
          });
        }
        const started = await startAcpSession({
          agentId: input.destination.agentId,
          conversationId,
          userId: user.id,
        });
        sessionId = started.sessionId;
      }
      promptAcpSession(sessionId, text, user.id);
      return { conversationId, messageId, sessionId, rendered };
    }

    // Agent: message persisted; the client streams the answer via
    // POST /api/agent (regenerate) so tokens render live.
    const messageId = await appendContextUserMessage(
      conversationId,
      user.id,
      input.message,
      rendered,
      items,
    );
    return { conversationId, messageId, rendered };
  });
