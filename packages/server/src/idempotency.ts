import { createHash } from 'node:crypto';
import { idempotencyKeys } from '@dockflow/client/db/idempotency-schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { and, eq, lte, sql } from 'drizzle-orm';
import type { requireDb } from './procedure';

/**
 * Idempotency for API/MCP mutations (database contracts §8): a caller
 * supplies a key, the first call claims `(workspace_id, actor_id, key)`, executes
 * and stores its response; a replay with the identical request
 * returns the stored response without re-executing, and the same key
 * with a different request is a typed conflict. Fail-closed
 * throughout: invalid input throws before any DB write, an in-flight
 * claim never replays a half-written response, and a response too
 * large to store blocks re-execution instead of silently duplicating.
 * Wired generically at both mutation surfaces — tRPC
 * (`Idempotency-Key` header, `procedure.ts`) and MCP
 * (`_idempotencyKey` tool argument, `mcp/call-tool.ts`) — so every
 * mutating procedure, upload completion included, honours keys with
 * no per-panel code. `actor_id` is the account id and every claim
 * carries an explicit `workspace_id` (both surfaces resolve the
 * actor's personal workspace until an active-workspace context
 * exists), so keys are scoped per workspace + account across
 * transports and the same key in another workspace never replays
 * or conflicts with this one. A key that cannot be
 * honoured is refused, never ignored: blank header, key on a query
 * or public procedure, secret-bearing path, and a batched tRPC
 * request under one header (`idempotency-batch-refusal.ts`).
 * Behaviour through both real surfaces is proven by
 * `.dev/scripts/idempotency-api-smoke.ts`.
 */

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export interface IdempotencyClaim {
  workspaceId: string;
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
const WORKSPACE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** SHA-256 hex of the canonical request payload. */
export function hashIdempotentRequest(payload: string): string {
  return createHash('sha256').update(payload).digest('hex');
}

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

export function idempotencyExpiry(
  now: Date = new Date(),
  ttlMs: number = IDEMPOTENCY_TTL_MS,
): Date {
  if (!Number.isSafeInteger(ttlMs) || ttlMs < 1) {
    throw new Error(`idempotency: invalid ttlMs ${ttlMs}`);
  }
  return new Date(now.getTime() + ttlMs);
}

/**
 * Replay-window length, operator-configurable via
 * `DOCKFLOW_IDEMPOTENCY_TTL_HOURS` (whole hours, 1–720); the 24 h
 * default matches the foundation. An invalid value fails closed
 * rather than silently picking a window.
 */
export function resolveIdempotencyTtlMs(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.DOCKFLOW_IDEMPOTENCY_TTL_HOURS?.trim();
  if (!raw) return IDEMPOTENCY_TTL_MS;
  const hours = Number(raw);
  if (!Number.isSafeInteger(hours) || hours < 1 || hours > 720) {
    throw new Error(
      `idempotency: DOCKFLOW_IDEMPOTENCY_TTL_HOURS must be whole hours 1-720, got ${raw}`,
    );
  }
  return hours * 60 * 60 * 1000;
}

/**
 * Canonical JSON for request hashing: object keys sorted at every
 * depth, JSON semantics for undefined/non-finite values, and a hard
 * refusal for values JSON cannot represent (bigint, function,
 * symbol, invalid Date, circular structure) so two different
 * requests can never hash alike by accident and a cyclic input is
 * refused by name instead of overflowing the stack. Shared
 * (non-cyclic) references are fine: only ancestors count as a cycle.
 */
function canonicalIdempotentJson(value: unknown, ancestors: Set<object> = new Set()): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    if (ancestors.has(value)) {
      throw new Error('idempotency: request input is circular and cannot be hashed');
    }
    ancestors.add(value);
    try {
      return `[${value
        .map((entry) => canonicalIdempotentJson(entry === undefined ? null : entry, ancestors))
        .join(',')}]`;
    } finally {
      ancestors.delete(value);
    }
  }
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return JSON.stringify(value);
    case 'number':
      return Number.isFinite(value) ? JSON.stringify(value) : 'null';
    case 'object': {
      if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) {
          throw new Error('idempotency: request input contains an invalid Date');
        }
        return JSON.stringify(value.toISOString());
      }
      if (ancestors.has(value)) {
        throw new Error('idempotency: request input is circular and cannot be hashed');
      }
      ancestors.add(value);
      try {
        const entries = Object.entries(value as Record<string, unknown>)
          .filter(([, entry]) => entry !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        return `{${entries
          .map(
            ([key, entry]) => `${JSON.stringify(key)}:${canonicalIdempotentJson(entry, ancestors)}`,
          )
          .join(',')}}`;
      } finally {
        ancestors.delete(value);
      }
    }
    default:
      throw new Error(`idempotency: request input is not JSON-representable (${typeof value})`);
  }
}

/** Request hash binding a key to one procedure path + exact input. */
export function hashIdempotentProcedureRequest(path: string, input: unknown): string {
  if (!path.trim()) throw new Error('idempotency: procedure path must not be empty');
  return hashIdempotentRequest(canonicalIdempotentJson({ path, input: input ?? null }));
}

/**
 * Procedures whose responses must never be persisted for replay:
 * secret-bearing surfaces (keychain ciphertext, provider auth,
 * clipboard payloads) and one-time secret minting. A key supplied
 * for one of these is refused with this reason, never ignored.
 */
const SECRET_PATH_PREFIXES = ['keychain.', 'githubAuth.', 'clipboard.'];
const SECRET_PATHS = new Set(['mcp.createToken']);

export function idempotencyRefusalReason(path: string): string | null {
  if (SECRET_PATHS.has(path) || SECRET_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return `idempotency keys are not accepted for ${path}: its response may carry secret material and is never stored for replay`;
  }
  return null;
}

export class IdempotencyConflictError extends Error {
  readonly code = 'IDEMPOTENCY_CONFLICT';
  constructor(key: string) {
    super(
      `idempotency conflict: key "${key}" was already used for a different request; use a new key for a new request`,
    );
    this.name = 'IdempotencyConflictError';
  }
}

export class IdempotencyInProgressError extends Error {
  readonly code = 'IDEMPOTENCY_IN_PROGRESS';
  constructor(key: string) {
    super(
      `idempotency in progress: key "${key}" is still executing; retry the identical request to receive its result`,
    );
    this.name = 'IdempotencyInProgressError';
  }
}

export class IdempotencyReplayUnavailableError extends Error {
  readonly code = 'IDEMPOTENCY_REPLAY_UNAVAILABLE';
  constructor(key: string) {
    super(
      `idempotency replay unavailable: key "${key}" completed with a response too large to store; the request was not re-executed, use a new key only if repeating it is intended`,
    );
    this.name = 'IdempotencyReplayUnavailableError';
  }
}

/**
 * Storage seam for the executor: the Postgres implementation below,
 * and an in-memory equivalent in unit tests. `claim` is the atomic
 * insert-or-conflict on the `(workspace_id, actor_id, key)` primary
 * key; every read/write is workspace-scoped the same way.
 */
export interface IdempotencyStore {
  claim(claim: IdempotencyClaim, expiresAt: Date): Promise<'claimed' | 'exists'>;
  get(workspaceId: string, actorId: string, key: string): Promise<StoredIdempotencyKey | null>;
  complete(claim: IdempotencyClaim, response: unknown): Promise<boolean>;
  release(claim: IdempotencyClaim): Promise<void>;
  deleteExpired(claim: IdempotencyClaim, now: Date): Promise<boolean>;
}

/** Stored-response envelope: distinguishes a stored `null`/scalar
 * result from "nothing stored" and carries the oversized marker. */
interface StoredResponseEnvelope {
  v: 1;
  result?: unknown;
  oversized?: true;
}

/** Matches the schema's `metadata` JSONB size cap (1 MiB). */
const IDEMPOTENCY_MAX_RESPONSE_BYTES = 1024 * 1024;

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

export interface IdempotentRun<T> {
  result: T;
  replayed: boolean;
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

type Db = ReturnType<typeof requireDb>;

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

interface IdempotencySweepResult {
  deleted: number;
  batches: number;
}

/**
 * Expiry sweep (issue #323): hard-delete keys past `expires_at` in
 * bounded batches (the expiry index serves the scan), so the table
 * holds only the live replay window. A key is replayable until its
 * expiry instant; the sweep deletes strictly past it, matching
 * `decideIdempotency`'s expired-proceeds rule. Safe to run
 * concurrently with claims: deleting an expired row and a claim
 * re-inserting the same (workspace, actor, key) serialize on the
 * primary key.
 */
export async function sweepExpiredIdempotencyKeys(
  db: Db,
  options: { now?: Date; batchSize?: number; maxBatches?: number } = {},
): Promise<IdempotencySweepResult> {
  const now = options.now ?? new Date();
  const batchSize = options.batchSize ?? 1000;
  const maxBatches = options.maxBatches ?? 100;
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) {
    throw new Error(`idempotency sweep: invalid batchSize ${batchSize}`);
  }
  if (!Number.isSafeInteger(maxBatches) || maxBatches < 1) {
    throw new Error(`idempotency sweep: invalid maxBatches ${maxBatches}`);
  }
  let deleted = 0;
  let batches = 0;
  while (batches < maxBatches) {
    const rows = await db
      .delete(idempotencyKeys)
      .where(
        sql`(${idempotencyKeys.workspaceId}, ${idempotencyKeys.actorId}, ${idempotencyKeys.key}) in (
          select workspace_id, actor_id, key from ${idempotencyKeys}
          where ${idempotencyKeys.expiresAt} <= ${now}
          order by ${idempotencyKeys.expiresAt}
          limit ${batchSize}
        )`,
      )
      .returning({ key: idempotencyKeys.key });
    batches += 1;
    deleted += rows.length;
    if (rows.length < batchSize) break;
  }
  return { deleted, batches };
}
