import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, gt } from 'drizzle-orm';
import { z } from 'zod';
import { allocateAgentSeq } from './agent/allocate-agent-seq';
import { ensureAgentSeq } from './agent/ensure-agent-seq';
import { firstTextPart } from './agent/first-text-part';
import { ownedConversation } from './agent/owned-conversation';
import { touchConversation } from './agent/touch-conversation';
import { assistantName } from './assistant-name';
import { agentMessages, conversations } from './db/schema';
import { isAssistantOwner } from './is-assistant-owner';
import { mcpBearerConfigured } from './mcp/mcp-bearer-configured';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';

/**
 * Direct assistant API (ADR-0013 superseded): the pinned Assistant
 * conversation in Postgres is the queue. The owner sends by persisting
 * a user message (Agent panel / context bus); the assistant agent
 * connects over MCP with the DOCKFLOW_MCP_TOKEN bearer (owner session)
 * and calls assistant.pending to read unanswered user messages and
 * assistant.reply to persist its answer. The panel polls
 * assistant.poll for the first assistant message after its send
 * cursor. No file mailbox.
 */

interface AssistantUser {
  id: string;
  email: string;
  name: string;
}

async function requireOwner(candidate: AssistantUser): Promise<void> {
  if (!(await isAssistantOwner(candidate))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'The Assistant is only available to the machine owner account',
    });
  }
}

async function ownedAssistantConversation(userId: string, conversationId: number) {
  const conversation = await ownedConversation(userId, conversationId);
  if (conversation.kind !== 'assistant') {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Conversation ${conversationId} is not an Assistant conversation`,
    });
  }
  return conversation;
}

export const assistantRouter = t.router({
  status: protectedProcedure.query(async ({ ctx }) => ({
    // Direct API: the assistant reaches Dockflow over MCP, so a
    // configured bearer is part of availability, stated honestly.
    available: (await isAssistantOwner(ctx.session.user)) && mcpBearerConfigured(),
    name: assistantName(),
  })),

  /**
   * Register a send whose user message is already persisted; returns
   * the seq cursor the panel polls after. Fails closed when no MCP
   * bearer is configured, since no assistant could ever answer.
   */
  send: protectedProcedure
    .input(z.object({ conversationId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      await requireOwner(ctx.session.user);
      if (!mcpBearerConfigured()) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'Assistant unavailable: DOCKFLOW_MCP_TOKEN is not configured',
        });
      }
      const conversation = await ownedAssistantConversation(
        ctx.session.user.id,
        input.conversationId,
      );
      return { conversationId: conversation.id, afterSeq: conversation.lastSeq };
    }),

  /** First assistant reply after the send cursor, or waiting. */
  poll: protectedProcedure
    .input(
      z.object({
        conversationId: z.number().int(),
        afterSeq: z.number().int().min(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireOwner(ctx.session.user);
      await ownedAssistantConversation(ctx.session.user.id, input.conversationId);
      const db = requireDb();
      const [reply] = await db
        .select()
        .from(agentMessages)
        .where(
          and(
            eq(agentMessages.conversationId, input.conversationId),
            eq(agentMessages.role, 'assistant'),
            gt(agentMessages.seq, input.afterSeq),
          ),
        )
        .orderBy(asc(agentMessages.seq))
        .limit(1);
      if (!reply) return { status: 'waiting' as const };
      return {
        status: 'done' as const,
        seq: reply.seq,
        text: firstTextPart(reply.parts),
      };
    }),

  /**
   * Unanswered user messages across the owner's Assistant
   * conversations (everything after the last assistant reply), for
   * the assistant agent connecting over MCP.
   */
  pending: protectedProcedure.query(async ({ ctx }) => {
    await requireOwner(ctx.session.user);
    const db = requireDb();
    const owned = await db
      .select()
      .from(conversations)
      .where(
        and(eq(conversations.userId, ctx.session.user.id), eq(conversations.kind, 'assistant')),
      )
      .orderBy(desc(conversations.updatedAt), desc(conversations.id));
    const pending = [];
    for (const conversation of owned) {
      const [lastReply] = await db
        .select({ seq: agentMessages.seq })
        .from(agentMessages)
        .where(
          and(
            eq(agentMessages.conversationId, conversation.id),
            eq(agentMessages.role, 'assistant'),
          ),
        )
        .orderBy(desc(agentMessages.seq))
        .limit(1);
      const rows = await db
        .select()
        .from(agentMessages)
        .where(
          and(
            eq(agentMessages.conversationId, conversation.id),
            eq(agentMessages.role, 'user'),
            gt(agentMessages.seq, lastReply?.seq ?? 0),
          ),
        )
        .orderBy(asc(agentMessages.seq));
      if (rows.length > 0) {
        pending.push({
          conversationId: conversation.id,
          title: conversation.title,
          messages: rows.map((row) => ({
            id: row.id,
            seq: row.seq,
            text: firstTextPart(row.parts),
            parts: row.parts as unknown,
            createdAt: row.createdAt.toISOString(),
          })),
        });
      }
    }
    return pending;
  }),

  /** Persist the assistant agent's reply directly into the conversation. */
  reply: protectedProcedure
    .input(
      z.object({
        conversationId: z.number().int(),
        text: z.string().min(1).max(100_000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireOwner(ctx.session.user);
      const conversation = await ownedAssistantConversation(
        ctx.session.user.id,
        input.conversationId,
      );
      const db = requireDb();
      const parts = [{ type: 'text', text: input.text }];
      const row = await db.transaction(async (tx) => {
        await ensureAgentSeq(tx, input.conversationId);
        const seq = await allocateAgentSeq(tx, input.conversationId);
        const [inserted] = await tx
          .insert(agentMessages)
          .values({
            conversationId: input.conversationId,
            senderId: ctx.session.user.id,
            seq,
            role: 'assistant',
            parts,
          })
          .returning({ id: agentMessages.id, seq: agentMessages.seq });
        return inserted;
      });
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      await touchConversation(conversation, 'assistant', parts);
      return { id: row.id, seq: row.seq };
    }),
});
