import { HASH_RE, type IdempotencyClaim } from './idempotency';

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
