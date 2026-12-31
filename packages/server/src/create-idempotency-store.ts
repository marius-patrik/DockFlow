import { and, eq, lte } from 'drizzle-orm';
import { idempotencyKeys } from './db/idempotency-schema';
import type { Db, IdempotencyClaim, IdempotencyStore } from './idempotency';

/** Postgres-backed store over `idempotency_keys`. */
export function createIdempotencyStore(db: Db): IdempotencyStore {
  const whereClaim = (claim: IdempotencyClaim) =>
    and(
      eq(idempotencyKeys.workspaceId, claim.workspaceId),
      eq(idempotencyKeys.actorId, claim.actorId),
      eq(idempotencyKeys.key, claim.key),
    );
  return {
    async claim(claim, expiresAt) {
      const inserted = await db
        .insert(idempotencyKeys)
        .values({
          workspaceId: claim.workspaceId,
          actorId: claim.actorId,
          key: claim.key,
          requestHash: claim.requestHash,
          status: 'in_progress',
          response: null,
          expiresAt,
        })
        .onConflictDoNothing({
          target: [idempotencyKeys.workspaceId, idempotencyKeys.actorId, idempotencyKeys.key],
        })
        .returning({ key: idempotencyKeys.key });
      return inserted.length > 0 ? 'claimed' : 'exists';
    },
    async get(workspaceId, actorId, key) {
      const [row] = await db
        .select({
          requestHash: idempotencyKeys.requestHash,
          status: idempotencyKeys.status,
          response: idempotencyKeys.response,
          expiresAt: idempotencyKeys.expiresAt,
        })
        .from(idempotencyKeys)
        .where(
          and(
            eq(idempotencyKeys.workspaceId, workspaceId),
            eq(idempotencyKeys.actorId, actorId),
            eq(idempotencyKeys.key, key),
          ),
        )
        .limit(1);
      if (!row) return null;
      return {
        requestHash: row.requestHash,
        status: row.status === 'completed' ? 'completed' : 'in_progress',
        response: row.response,
        expiresAt: row.expiresAt,
      };
    },
    async complete(claim, response) {
      const updated = await db
        .update(idempotencyKeys)
        .set({ status: 'completed', response })
        .where(
          and(
            whereClaim(claim),
            eq(idempotencyKeys.requestHash, claim.requestHash),
            eq(idempotencyKeys.status, 'in_progress'),
          ),
        )
        .returning({ key: idempotencyKeys.key });
      return updated.length > 0;
    },
    async release(claim) {
      await db
        .delete(idempotencyKeys)
        .where(
          and(
            whereClaim(claim),
            eq(idempotencyKeys.requestHash, claim.requestHash),
            eq(idempotencyKeys.status, 'in_progress'),
          ),
        );
    },
    async deleteExpired(claim, now) {
      const deleted = await db
        .delete(idempotencyKeys)
        .where(and(whereClaim(claim), lte(idempotencyKeys.expiresAt, now)))
        .returning({ key: idempotencyKeys.key });
      return deleted.length > 0;
    },
  };
}
