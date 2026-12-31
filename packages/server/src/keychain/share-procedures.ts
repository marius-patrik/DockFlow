/**
 * Keychain sharing with expiry (PLAN row 79). Create/list/revoke are
 * owner-only; redeem is the one public keychain procedure — it takes
 * the link token, hashes it, and returns ciphertext only while the
 * share is active (not expired, not revoked, view cap not reached),
 * counting the view. The share key never reaches the server, so
 * redeeming reveals nothing without the link fragment.
 * Form follows function.
 */

import { createHash, randomUUID } from 'node:crypto';
import { keychainShareStatus } from '@dockflow/plugin-keychain/functions/keychain-sharing/keychain-share-status';
import { resolveShareLimits } from '@dockflow/plugin-keychain/functions/keychain-sharing/resolve-share-limits';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { keychainItems, keychainShares } from '../db/keychain-schema';
import { keysetPage } from '../keyset-page';
import { protectedProcedure, publicProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { requireKeysetCursor } from '../require-keyset-cursor';
import { base64Input, idInput, itemTypeInput } from './keychain-inputs';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function shareToClient(row: typeof keychainShares.$inferSelect) {
  return {
    id: row.id,
    itemId: row.itemId,
    title: row.title,
    type: row.type,
    expiresAt: row.expiresAt.toISOString(),
    maxViews: row.maxViews,
    viewCount: row.viewCount,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    status: keychainShareStatus(
      {
        expiresAt: row.expiresAt.toISOString(),
        maxViews: row.maxViews,
        viewCount: row.viewCount,
        revokedAt: row.revokedAt?.toISOString() ?? null,
      },
      Date.now(),
    ),
  };
}

export const shareProcedures = t.router({
  create: protectedProcedure
    .input(
      z.object({
        itemId: idInput,
        token: z
          .string()
          .min(32)
          .max(128)
          .regex(/^[A-Za-z0-9_-]+$/),
        encryptedPayload: base64Input,
        expiryHours: z.number().min(1).max(8760).optional(),
        maxViews: z.number().int().min(0).max(1000).optional(),
        defaultExpiryHours: z.number().min(1).max(8760).default(24),
        defaultMaxViews: z.number().int().min(0).max(1000).default(0),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [item] = await db
        .select()
        .from(keychainItems)
        .where(
          and(eq(keychainItems.id, input.itemId), eq(keychainItems.userId, ctx.session.user.id)),
        )
        .limit(1);
      if (!item) throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found' });
      const limits = resolveShareLimits({ ...input, now: Date.now() });
      const [row] = await db
        .insert(keychainShares)
        .values({
          id: randomUUID(),
          userId: ctx.session.user.id,
          itemId: item.id,
          tokenHash: hashToken(input.token),
          title: item.title,
          type: item.type,
          encryptedPayload: input.encryptedPayload,
          expiresAt: limits.expiresAt,
          maxViews: limits.maxViews,
        })
        .returning();
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Share failed' });
      return shareToClient(row);
    }),
  /**
   * Keyset-paged in `(created_at, id)` desc (database.md
   * §22) — the order this list already used. Owner and
   * optional item filters plus the tuple resume are in the
   * SQL WHERE before the `limit + 1` probe; expired/revoked
   * shares stay listed with their computed status, as before.
   * `shareToClient` redaction is unchanged: no token hash, no
   * ciphertext in list rows.
   */
  list: protectedProcedure
    .input(
      z
        .object({
          itemId: idInput.optional(),
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (created_at, id) desc (database.md §22).
      const limit = input?.limit ?? 50;
      const cursor = requireKeysetCursor(input?.cursor);
      const db = requireDb();
      const rows = await db
        .select()
        .from(keychainShares)
        .where(
          and(
            eq(keychainShares.userId, ctx.session.user.id),
            input?.itemId ? eq(keychainShares.itemId, input.itemId) : undefined,
            cursor
              ? or(
                  lt(keychainShares.createdAt, new Date(cursor.createdAt)),
                  and(
                    eq(keychainShares.createdAt, new Date(cursor.createdAt)),
                    lt(keychainShares.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(keychainShares.createdAt), desc(keychainShares.id))
        .limit(limit + 1);
      const page = keysetPage(rows, limit, (row) => ({
        createdAt: row.createdAt.toISOString(),
        id: row.id,
      }));
      return { items: page.items.map(shareToClient), nextCursor: page.nextCursor };
    }),
  revoke: protectedProcedure.input(z.object({ id: idInput })).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const [row] = await db
      .update(keychainShares)
      .set({ revokedAt: new Date() })
      .where(and(eq(keychainShares.id, input.id), eq(keychainShares.userId, ctx.session.user.id)))
      .returning();
    if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Share not found' });
    return shareToClient(row);
  }),
  /** Public: token in, ciphertext out — only while active. Counts the view. */
  redeem: publicProcedure
    .input(
      z.object({
        token: z
          .string()
          .min(32)
          .max(128)
          .regex(/^[A-Za-z0-9_-]+$/),
      }),
    )
    .mutation(async ({ input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(keychainShares)
        .where(eq(keychainShares.tokenHash, hashToken(input.token)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Share link not found' });
      const status = keychainShareStatus(
        {
          expiresAt: row.expiresAt.toISOString(),
          maxViews: row.maxViews,
          viewCount: row.viewCount,
          revokedAt: row.revokedAt?.toISOString() ?? null,
        },
        Date.now(),
      );
      if (status !== 'active') {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message:
            status === 'expired'
              ? 'This share link has expired'
              : status === 'revoked'
                ? 'This share link was revoked'
                : 'This share link has reached its view limit',
        });
      }
      const [counted] = await db
        .update(keychainShares)
        .set({ viewCount: sql`${keychainShares.viewCount} + 1` })
        .where(eq(keychainShares.id, row.id))
        .returning();
      return {
        itemId: row.itemId,
        title: row.title,
        type: itemTypeInput.parse(row.type),
        encryptedPayload: row.encryptedPayload,
        expiresAt: row.expiresAt.toISOString(),
        viewsRemaining:
          row.maxViews > 0
            ? Math.max(0, row.maxViews - (counted?.viewCount ?? row.viewCount + 1))
            : null,
      };
    }),
});
