import { createHash } from 'node:crypto';

/**
 * Idempotency decision logic (database contracts §8, TODO row 136).
 * Pure and fail-closed: invalid input throws before any DB write, a
 * hash mismatch is a conflict (never a silent replay), and an
 * in-flight claim never replays a half-written response.
 */

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export interface IdempotencyClaim {
  actorId: string;
  key: string;
  requestHash: string;
}

export interface StoredIdempotencyKey {
  requestHash: string;
  status: 'in_progress' | 'completed';
  response: unknown;
  expiresAt: Date;
}

export type IdempotencyDecision =
  | { kind: 'proceed' }
  | { kind: 'replay'; response: unknown }
  | { kind: 'conflict' }
  | { kind: 'in_progress' };

const HASH_RE = /^[0-9a-f]{64}$/;

/** SHA-256 hex of the canonical request payload. */
export function hashIdempotentRequest(payload: string): string {
  return createHash('sha256').update(payload).digest('hex');
}

export function validateIdempotencyClaim(claim: IdempotencyClaim): IdempotencyClaim {
  const actorId = claim.actorId.trim();
  const key = claim.key.trim();
  if (!actorId) throw new Error('idempotency: actorId must not be empty');
  if (!key || key.length > 255) {
    throw new Error('idempotency: key must be 1-255 characters');
  }
  if (!HASH_RE.test(claim.requestHash)) {
    throw new Error('idempotency: requestHash must be lowercase sha256 hex');
  }
  return { actorId, key, requestHash: claim.requestHash };
}

export function decideIdempotency(
  claim: IdempotencyClaim,
  stored: StoredIdempotencyKey | null,
  now: Date = new Date(),
): IdempotencyDecision {
  const valid = validateIdempotencyClaim(claim);
  if (!stored || stored.expiresAt.getTime() <= now.getTime()) {
    return { kind: 'proceed' };
  }
  if (stored.requestHash !== valid.requestHash) return { kind: 'conflict' };
  if (stored.status === 'in_progress') return { kind: 'in_progress' };
  return { kind: 'replay', response: stored.response };
}

export function idempotencyExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + IDEMPOTENCY_TTL_MS);
}
