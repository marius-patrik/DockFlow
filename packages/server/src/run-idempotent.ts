import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { decideIdempotency } from './decide-idempotency';
import {
  IDEMPOTENCY_MAX_RESPONSE_BYTES,
  type IdempotencyClaim,
  IdempotencyConflictError,
  IdempotencyInProgressError,
  IdempotencyReplayUnavailableError,
  type IdempotencyStore,
  type IdempotentRun,
  type StoredResponseEnvelope,
} from './idempotency';
import { idempotencyExpiry } from './idempotency-expiry';
import { resolveIdempotencyTtlMs } from './resolve-idempotency-ttl-ms';
import { validateIdempotencyClaim } from './validate-idempotency-claim';

function responseEnvelope(result: unknown): StoredResponseEnvelope {
  let text: string | undefined;
  try {
    text = JSON.stringify(result ?? null);
  } catch (error) {
    ignoreCaughtError(
      'response envelope in idempotency',
      error,
      'unserialisable result is stored without a replay body',
    );
    text = undefined;
  }
  if (text === undefined || Buffer.byteLength(text, 'utf8') > IDEMPOTENCY_MAX_RESPONSE_BYTES) {
    return { v: 1, oversized: true };
  }
  return { v: 1, result: JSON.parse(text) as unknown };
}

function unwrapStoredResponse(key: string, stored: unknown): unknown {
  const envelope = stored as StoredResponseEnvelope | null;
  if (!envelope || typeof envelope !== 'object' || envelope.v !== 1) {
    throw new IdempotencyReplayUnavailableError(key);
  }
  if (envelope.oversized) throw new IdempotencyReplayUnavailableError(key);
  return envelope.result ?? null;
}

/**
 * Execute `execute` at most once per `(workspaceId, actorId, key)`: claim first,
 * replay a completed identical request, refuse a conflicting or
 * in-flight one, take over an expired claim, and release the claim
 * when execution fails so the caller can retry the same key. The
 * stored response is the JSON round-trip of the result — exactly
 * what both transports serialise — so a replay is byte-identical on
 * the wire.
 */
export async function runIdempotent<T>(
  store: IdempotencyStore,
  claimInput: IdempotencyClaim,
  execute: () => Promise<T>,
  options: { now?: Date; ttlMs?: number } = {},
): Promise<IdempotentRun<T>> {
  const claim = validateIdempotencyClaim(claimInput);
  const now = options.now ?? new Date();
  const ttlMs = options.ttlMs ?? resolveIdempotencyTtlMs();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const claimed = await store.claim(claim, idempotencyExpiry(now, ttlMs));
    if (claimed === 'claimed') {
      let result: T;
      try {
        result = await execute();
      } catch (error) {
        await store.release(claim).catch((error: unknown) => {
          reportCaughtError('run idempotent in idempotency', error);
        });
        throw error;
      }
      const completed = await store.complete(claim, responseEnvelope(result));
      if (!completed) {
        throw new Error(
          `idempotency: claim for key "${claim.key}" vanished before its response was stored`,
        );
      }
      return { result, replayed: false };
    }
    const stored = await store.get(claim.workspaceId, claim.actorId, claim.key);
    const decision = decideIdempotency(claim, stored, now);
    if (decision.kind === 'replay') {
      return { result: unwrapStoredResponse(claim.key, decision.response) as T, replayed: true };
    }
    if (decision.kind === 'conflict') throw new IdempotencyConflictError(claim.key);
    if (decision.kind === 'in_progress') throw new IdempotencyInProgressError(claim.key);
    // Expired (or raced away): clear the stale row and claim again.
    await store.deleteExpired(claim, now);
  }
  throw new IdempotencyInProgressError(claim.key);
}
