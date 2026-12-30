import {
  type ConversationParticipantRole,
  conversationParticipants,
  conversations,
} from '@dockflow/client/db/schema';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { requireDb } from './procedure';

/**
 * Conversation participants mechanism (database.md §1): every
 * conversation writer ensures the owner's participant row in the same
 * transaction, and read-cursor writes land on the participant row
 * (per-user truth) with the conversation row's owner cursor kept as
 * the synced projection list/serialize reads already use. Cursors
 * only move forward (`greatest`), so a stale mark-read can never
 * rewind another device's progress.
 */

type Db = ReturnType<typeof requireDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type ParticipantDb = Db | Tx;

export interface EnsureParticipantInput {
  conversationId: number;
  userId: string;
  workspaceId: string;
  role: ConversationParticipantRole;
  lastReadSeq?: number;
}

/** Idempotent participant ensure; an existing row keeps its cursor/mute. */
export async function ensureConversationParticipant(
  db: ParticipantDb,
  input: EnsureParticipantInput,
): Promise<void> {
  await db
    .insert(conversationParticipants)
    .values({
      conversationId: input.conversationId,
      userId: input.userId,
      workspaceId: input.workspaceId,
      role: input.role,
      lastReadSeq: input.lastReadSeq ?? 0,
    })
    .onConflictDoNothing({
      target: [conversationParticipants.conversationId, conversationParticipants.userId],
    });
}

/**
 * Advance one participant's read cursor (monotonic). When the
 * participant is the conversation owner, the conversation projection
 * moves with it in the same statement batch (caller holds the
 * conversation row lock on the mark-read path).
 */
export async function advanceParticipantReadCursor(
  db: ParticipantDb,
  input: { conversationId: number; userId: string; workspaceId: string; seq: number },
): Promise<number> {
  await ensureConversationParticipant(db, {
    conversationId: input.conversationId,
    userId: input.userId,
    workspaceId: input.workspaceId,
    role: 'member',
  });
  const [row] = await db
    .update(conversationParticipants)
    .set({
      lastReadSeq: sql`greatest(${conversationParticipants.lastReadSeq}, ${input.seq})`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(conversationParticipants.conversationId, input.conversationId),
        eq(conversationParticipants.userId, input.userId),
      ),
    )
    .returning({ lastReadSeq: conversationParticipants.lastReadSeq });
  const lastReadSeq = row?.lastReadSeq ?? input.seq;
  await db
    .update(conversations)
    .set({
      lastReadSeq: sql`greatest(${conversations.lastReadSeq}, ${lastReadSeq})`,
    })
    .where(and(eq(conversations.id, input.conversationId), eq(conversations.userId, input.userId)));
  return lastReadSeq;
}

export async function listConversationParticipants(db: ParticipantDb, conversationId: number) {
  return db
    .select()
    .from(conversationParticipants)
    .where(eq(conversationParticipants.conversationId, conversationId))
    .orderBy(asc(conversationParticipants.joinedAt), asc(conversationParticipants.userId));
}

export async function setParticipantMuted(
  db: ParticipantDb,
  input: { conversationId: number; userId: string; workspaceId: string; muted: boolean },
): Promise<boolean> {
  await ensureConversationParticipant(db, {
    conversationId: input.conversationId,
    userId: input.userId,
    workspaceId: input.workspaceId,
    role: 'member',
  });
  const rows = await db
    .update(conversationParticipants)
    .set({ muted: input.muted, updatedAt: new Date() })
    .where(
      and(
        eq(conversationParticipants.conversationId, input.conversationId),
        eq(conversationParticipants.userId, input.userId),
      ),
    )
    .returning({ userId: conversationParticipants.userId });
  return rows.length > 0;
}
