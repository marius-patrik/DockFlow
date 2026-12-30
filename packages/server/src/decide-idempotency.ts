import type { IdempotencyClaim, IdempotencyDecision, StoredIdempotencyKey } from './idempotency';
import { validateIdempotencyClaim } from './validate-idempotency-claim';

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
