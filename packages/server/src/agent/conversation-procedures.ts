import { agentMessages, conversations } from '@dockflow/client/db/schema';
import { branchTitle } from '@dockflow/client/lib/panel-ux/branch-title';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import {
  ensureConversationParticipant,
  listConversationParticipants,
  setParticipantMuted,
} from '../conversation-participants';
import { decodeKeysetCursor } from '../decode-keyset-cursor';
import { trashRetentionDaysForUser } from '../file-trash/trash-retention-days-for-user';
import { KEYSET_PAGE_DEFAULT, KEYSET_PAGE_MAX } from '../keyset-list-input';
import { protectedProcedure, requireDb, t } from '../procedure';
import { ensureAgentSeq } from './agent-seq';
import { conversationTrashKeysetPage } from './conversation-trash-keyset-page';
import { conversationsKeysetPage } from './conversations-keyset-page';
import { decodeConversationTrashCursor } from './decode-conversation-trash-cursor';
import { ownedConversation } from './owned-conversation';
import { serializeConversation } from './serialize-conversation';

export const conversationsRouter = t.router({
  list: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(500).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (updated_at, id) desc (database.md
      // §22): no OFFSET, so concurrent updates cannot shift a page.
      // Malformed cursors fail closed, never restart at page one.
      const limit = input?.limit ?? 200;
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
        .from(conversations)
        .where(
          and(
            eq(conversations.userId, ctx.session.user.id),
            isNull(conversations.deletedAt),
            cursor
              ? or(
                  lt(conversations.updatedAt, cursor.updatedAt),
                  and(
                    eq(conversations.updatedAt, cursor.updatedAt),
                    lt(conversations.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(conversations.updatedAt), desc(conversations.id))
        .limit(limit + 1);
      const page = conversationsKeysetPage(rows, limit);
      return { items: page.items.map(serializeConversation), nextCursor: page.nextCursor };
    }),

  create: protectedProcedure
    .input(
      z
        .object({
          title: z.string().max(200).optional(),
          model: z.string().max(200).nullable().optional(),
          kind: z.enum(['agent', 'acp', 'assistant']).optional(),
          agentId: z.string().max(100).nullable().optional(),
        })
        .optional(),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(conversations)
          .values({
            userId: ctx.session.user.id,
            title: input?.title ?? '',
            model: input?.model ?? null,
            kind: input?.kind ?? 'agent',
            agentId: input?.agentId ?? null,
          })
          .returning();
        if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await ensureConversationParticipant(tx, {
          conversationId: row.id,
          userId: ctx.session.user.id,
          workspaceId: row.workspaceId,
          role: 'owner',
        });
        return serializeConversation(row);
      });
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

  /**
   * Branch a chat conversation from an earlier message: a new conversation
   * with the same model carrying copies of the first `messageCount`
   * persisted messages (seq renumbered from 1, read cursor at the tip), so
   * the fork can diverge without touching the original. Chat kind only —
   * Assistant is the single pinned bridge conversation and an ACP fork
   * would copy a transcript the new agent session never saw.
   */
  branch: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        messageCount: z.number().int().min(1).max(10_000),
        titleSuffix: z.string().max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const source = await ownedConversation(ctx.session.user.id, input.id);
      if (source.kind !== 'chat') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Only chat conversations can branch',
        });
      }
      const db = requireDb();
      return db.transaction(async (tx) => {
        // Order by the per-conversation seq, never id/timestamps
        // (database.md §13): seq is the commit-order counter, and
        // legacy NULL-seq rows are backfilled first so the branch
        // copies exactly the first messageCount in history order.
        await ensureAgentSeq(tx, source.id);
        const copied = await tx
          .select()
          .from(agentMessages)
          .where(eq(agentMessages.conversationId, source.id))
          .orderBy(asc(agentMessages.seq))
          .limit(input.messageCount);
        if (copied.length === 0) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Nothing to branch: the conversation has no saved messages yet',
          });
        }
        const [row] = await tx
          .insert(conversations)
          .values({
            userId: ctx.session.user.id,
            title: branchTitle(source.title, input.titleSuffix ?? '(branch)'),
            model: source.model,
            kind: 'chat',
            agentId: null,
            lastSeq: copied.length,
            lastReadSeq: copied.length,
          })
          .returning();
        if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await ensureConversationParticipant(tx, {
          conversationId: row.id,
          userId: ctx.session.user.id,
          workspaceId: row.workspaceId,
          role: 'owner',
          lastReadSeq: copied.length,
        });
        await tx.insert(agentMessages).values(
          copied.map((message, index) => ({
            conversationId: row.id,
            senderId: message.senderId,
            seq: index + 1,
            role: message.role,
            parts: message.parts,
          })),
        );
        return { ...serializeConversation(row), messageCount: copied.length };
      });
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

  /**
   * Chat trash (§12): delete soft-deletes into the trash, restorable
   * until the retention purge. The pinned Assistant never trashes.
   */
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const owned = await ownedConversation(ctx.session.user.id, input.id);
      if (owned.kind === 'assistant' || owned.kind === 'percy') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'The pinned Assistant conversation cannot be deleted',
        });
      }
      const db = requireDb();
      await db
        .update(conversations)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(conversations.id, input.id));
      return { id: input.id };
    }),

  /**
   * Trashed conversations, purging any past the retention
   * setting first (unchanged), then keyset-paged in
   * `(deleted_at, id)` desc (database.md §22) — the order
   * the trash already used. Owner + trashed filters and the
   * tuple resume are in the SQL WHERE before the
   * `limit + 1` probe, served by the partial trash index.
   * Item shape is the serialized conversation, unchanged.
   */
  trash: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(KEYSET_PAGE_MAX).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const cursor = decodeConversationTrashCursor(input?.cursor);
      const limit = input?.limit ?? KEYSET_PAGE_DEFAULT;
      const db = requireDb();
      const retentionDays = await trashRetentionDaysForUser(ctx.session.user.id);
      const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
      await db
        .delete(conversations)
        .where(
          and(
            eq(conversations.userId, ctx.session.user.id),
            isNotNull(conversations.deletedAt),
            lt(conversations.deletedAt, cutoff),
          ),
        );
      const rows = await db
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.userId, ctx.session.user.id),
            isNotNull(conversations.deletedAt),
            cursor
              ? or(
                  lt(conversations.deletedAt, new Date(cursor.deletedAt)),
                  and(
                    eq(conversations.deletedAt, new Date(cursor.deletedAt)),
                    lt(conversations.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(conversations.deletedAt), desc(conversations.id))
        .limit(limit + 1);
      const page = conversationTrashKeysetPage(rows, limit);
      return { items: page.items.map(serializeConversation), nextCursor: page.nextCursor };
    }),

  restore: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      await ownedConversation(ctx.session.user.id, input.id);
      const db = requireDb();
      const [row] = await db
        .update(conversations)
        .set({ deletedAt: null, updatedAt: new Date() })
        .where(eq(conversations.id, input.id))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
      return serializeConversation(row);
    }),

  deleteForever: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const owned = await ownedConversation(ctx.session.user.id, input.id);
      if (!owned.deletedAt) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Only trashed conversations can be deleted forever',
        });
      }
      const db = requireDb();
      await db.delete(conversations).where(eq(conversations.id, input.id));
      return { id: input.id };
    }),

  /** Participants with per-user role/read-cursor/mute (database.md §1). */
  participants: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const owned = await ownedConversation(ctx.session.user.id, input.id);
      const db = requireDb();
      await ensureConversationParticipant(db, {
        conversationId: owned.id,
        userId: ctx.session.user.id,
        workspaceId: owned.workspaceId,
        role: 'owner',
        lastReadSeq: owned.lastReadSeq,
      });
      const rows = await listConversationParticipants(db, input.id);
      return rows.map((row) => ({
        userId: row.userId,
        role: row.role,
        lastReadSeq: row.lastReadSeq,
        muted: row.muted,
        joinedAt: row.joinedAt.toISOString(),
      }));
    }),

  setMuted: protectedProcedure
    .input(z.object({ id: z.number().int(), muted: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const owned = await ownedConversation(ctx.session.user.id, input.id);
      const db = requireDb();
      const muted = await setParticipantMuted(db, {
        conversationId: input.id,
        userId: ctx.session.user.id,
        workspaceId: owned.workspaceId,
        muted: input.muted,
      });
      return { id: input.id, muted: input.muted, updated: muted };
    }),
});
