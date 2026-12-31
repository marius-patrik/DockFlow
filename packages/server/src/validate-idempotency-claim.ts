import { HASH_RE, type IdempotencyClaim } from './idempotency';

const WORKSPACE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateIdempotencyClaim(claim: IdempotencyClaim): IdempotencyClaim {
  const workspaceId = claim.workspaceId.trim();
  const actorId = claim.actorId.trim();
  const key = claim.key.trim();
  if (!WORKSPACE_ID_RE.test(workspaceId)) {
    throw new Error('idempotency: workspaceId must be a workspace uuid');
  }
  if (!actorId) throw new Error('idempotency: actorId must not be empty');
  if (!key || key.length > 255) {
    throw new Error('idempotency: key must be 1-255 characters');
  }
  if (!HASH_RE.test(claim.requestHash)) {
    throw new Error('idempotency: requestHash must be lowercase sha256 hex');
  }
  return { workspaceId, actorId, key, requestHash: claim.requestHash };
}
