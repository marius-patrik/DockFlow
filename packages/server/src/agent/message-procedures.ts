import { isUuidv7 } from '@dockflow/client/lib/is-uuidv7';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, gt, lt } from 'drizzle-orm';
import { z } from 'zod';
import { advanceParticipantReadCursor } from '../conversation-participants';
import { agentMessages } from '../db/schema';
import { protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { partsInput, roleInput } from './agent-inputs';
import { agentPage } from './agent-page';
import { allocateAgentSeq } from './allocate-agent-seq';
import { allocateAgentSeqs } from './allocate-agent-seqs';
import { clampReadSeq } from './clamp-read-seq';
import { ensureAgentSeq } from './ensure-agent-seq';
import { hasLegacySeq } from './has-legacy-seq';
import { ownedConversation } from './owned-conversation';
import { touchConversation } from './touch-conversation';

const pageInput = z.object({
  conversationId: z.number().int(),
  /** Page size; omit for the whole conversation (legacy list behaviour). */
  limit: z.number().int().min(1).max(500).optional(),
  /** Keyset cursor: only messages with seq below this (older history). */
  beforeSeq: z.number().int().min(1).optional(),
  /** Keyset cursor: only messages with seq above this (catch-up). */
  afterSeq: z.number().int().min(0).optional(),
});

type MessageRow = typeof agentMessages.$inferSelect;

function serializeMessage(row: MessageRow) {
  return {
    // UUIDv7 message id (§12 contract) — safe in API/MCP surfaces.
    id: row.id,
    seq: row.seq,
    senderId: row.senderId,
    clientId: row.clientId,
    role: row.role,
    parts: row.parts as unknown,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Client-minted UUIDv7 send id; a retry with the same id is idempotent. */
const clientIdInput = z.string().refine(isUuidv7, 'clientId must be a UUIDv7').optional();

/**
 * Keyset-paginated history on (conversation_id, seq) — never OFFSET, so
 * concurrent appends cannot shift a page. Without cursors and with a
 * limit this returns the latest page; `beforeSeq` pages older,
 * `afterSeq` catches up newer. Messages always ascend by seq.
 */
async function fetchPage(input: z.infer<typeof pageInput>) {
  const db = requireDb();
  if (await hasLegacySeq(db, input.conversationId)) {
    await db.transaction(async (tx) => {
      await ensureAgentSeq(tx, input.conversationId);
    });
  }
  const conditions = [eq(agentMessages.conversationId, input.conversationId)];
  if (input.beforeSeq !== undefined) conditions.push(lt(agentMessages.seq, input.beforeSeq));
  if (input.afterSeq !== undefined) conditions.push(gt(agentMessages.seq, input.afterSeq));
  // Catch-up reads forwards; latest/older pages fetch newest-first.
  const direction = input.afterSeq !== undefined ? 'asc' : 'desc';
  const order = direction === 'asc' ? asc(agentMessages.seq) : desc(agentMessages.seq);
  if (input.limit === undefined) {
    const rows = await db
      .select()
      .from(agentMessages)
      .where(and(...conditions))
      .orderBy(asc(agentMessages.seq));
    return {
      messages: rows.map(serializeMessage),
      nextBeforeSeq: null,
      nextAfterSeq: null,
      hasMore: false,
    };
  }
  const rows = await db
    .select()
    .from(agentMessages)
    .where(and(...conditions))
    .orderBy(order)
    .limit(input.limit + 1);
  const page = agentPage(rows, input.limit, direction);
  return { ...page, messages: page.messages.map(serializeMessage) };
}

export const messagesRouter = t.router({
  list: protectedProcedure.input(pageInput).query(async ({ ctx, input }) => {
    await ownedConversation(ctx.session.user.id, input.conversationId);
    const page = await fetchPage(input);
    return page.messages;
  }),

  /** Keyset page + read-cursor state (DB slice 4, #297). */
  page: protectedProcedure.input(pageInput).query(async ({ ctx, input }) => {
    await ownedConversation(ctx.session.user.id, input.conversationId);
    const page = await fetchPage(input);
    // Re-read: fetchPage may have backfilled legacy seqs/cursors.
    const conversation = await ownedConversation(ctx.session.user.id, input.conversationId);
    return {
      ...page,
      lastSeq: conversation.lastSeq,
      lastReadSeq: conversation.lastReadSeq,
      unreadCount: Math.max(0, conversation.lastSeq - conversation.lastReadSeq),
    };
  }),

  /** Advance the owner read cursor (monotonic, clamped to lastSeq). */
  markRead: protectedProcedure
    .input(
      z.object({
        conversationId: z.number().int(),
        /** Defaults to the newest message. */
        seq: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const owned = await ownedConversation(ctx.session.user.id, input.conversationId);
      const db = requireDb();
      return db.transaction(async (tx) => {
        const cursors = await ensureAgentSeq(tx, input.conversationId);
        const requested = clampReadSeq(input.seq ?? cursors.lastSeq, cursors);
        // Participant row is the per-user cursor truth; the
        // conversation projection syncs inside the helper.
        const lastReadSeq = await advanceParticipantReadCursor(tx, {
          conversationId: input.conversationId,
          userId: ctx.session.user.id,
          workspaceId: owned.workspaceId,
          seq: requested,
        });
        return {
          lastSeq: cursors.lastSeq,
          lastReadSeq,
          unreadCount: Math.max(0, cursors.lastSeq - lastReadSeq),
        };
      });
    }),

  append: protectedProcedure
    .input(
      z.object({
        conversationId: z.number().int(),
        role: roleInput,
        parts: partsInput,
        clientId: clientIdInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const conversation = await ownedConversation(ctx.session.user.id, input.conversationId);
      const db = requireDb();
      const senderId = ctx.session.user.id;
      const row = await db.transaction(async (tx) => {
        // ensureAgentSeq holds the conversation row lock, so the
        // duplicate check and the seq allocation below serialize
        // against concurrent appends to this conversation. The
        // duplicate check runs BEFORE allocating a seq: a retried
        // send returns the existing row and burns no seq, keeping
        // the per-conversation sequence gapless (§12).
        await ensureAgentSeq(tx, input.conversationId);
        if (input.clientId !== undefined) {
          const [existing] = await tx
            .select({
              id: agentMessages.id,
              seq: agentMessages.seq,
              conversationId: agentMessages.conversationId,
            })
            .from(agentMessages)
            .where(
              and(eq(agentMessages.senderId, senderId), eq(agentMessages.clientId, input.clientId)),
            )
            .limit(1);
          if (existing) {
            // client_id is unique per sender, not per conversation:
            // reuse in another conversation is a client bug, refused
            // loudly instead of silently aliasing the first message.
            if (existing.conversationId !== input.conversationId) {
              throw new TRPCError({
                code: 'CONFLICT',
                message: 'clientId already used in another conversation',
              });
            }
            return { id: existing.id, seq: existing.seq, duplicate: true };
          }
        }
        const seq = await allocateAgentSeq(tx, input.conversationId);
        const [inserted] = await tx
          .insert(agentMessages)
          .values({
            conversationId: input.conversationId,
            senderId,
            clientId: input.clientId ?? null,
            seq,
            role: input.role,
            parts: input.parts ?? [],
          })
          .returning({ id: agentMessages.id, seq: agentMessages.seq });
        return inserted ? { ...inserted, duplicate: false } : undefined;
      });
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      if (!row.duplicate) await touchConversation(conversation, input.role, input.parts);
      return { id: row.id, seq: row.seq, senderId, clientId: input.clientId ?? null };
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
        const cursors = await ensureAgentSeq(tx, input.conversationId);
        await tx
          .delete(agentMessages)
          .where(eq(agentMessages.conversationId, input.conversationId));
        // Seqs keep advancing across a replace (never reused), so a read
        // cursor from before the edit cannot alias new messages. The
        // owner initiated the sync, so the result counts as read.
        const seqs = await allocateAgentSeqs(tx, input.conversationId, input.messages.length);
        if (input.messages.length > 0) {
          await tx.insert(agentMessages).values(
            input.messages.map((message, index) => {
              const seq = seqs[index];
              if (seq === undefined) throw new Error('seq allocation returned nothing');
              return {
                conversationId: input.conversationId,
                senderId: ctx.session.user.id,
                seq,
                role: message.role,
                parts: message.parts ?? [],
              };
            }),
          );
        }
        await advanceParticipantReadCursor(tx, {
          conversationId: input.conversationId,
          userId: ctx.session.user.id,
          workspaceId: conversation.workspaceId,
          seq: seqs[seqs.length - 1] ?? cursors.lastSeq,
        });
      });
      const firstUser = input.messages.find((message) => message.role === 'user');
      await touchConversation(conversation, firstUser ? 'user' : '', firstUser?.parts);
      return { count: input.messages.length };
    }),
});
