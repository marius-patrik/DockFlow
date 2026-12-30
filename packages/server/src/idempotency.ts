import type { requireDb } from './require-db';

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

export const HASH_RE = /^[0-9a-f]{64}$/;

/**
 * Procedures whose responses must never be persisted for replay:
 * secret-bearing surfaces (keychain ciphertext, provider auth,
 * clipboard payloads) and one-time secret minting. A key supplied
 * for one of these is refused with this reason, never ignored.
 */
export const SECRET_PATH_PREFIXES = ['keychain.', 'githubAuth.', 'clipboard.'];

export const SECRET_PATHS = new Set(['mcp.createToken']);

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
export interface StoredResponseEnvelope {
  v: 1;
  result?: unknown;
  oversized?: true;
}

/** Matches the schema's `metadata` JSONB size cap (1 MiB). */
export const IDEMPOTENCY_MAX_RESPONSE_BYTES = 1024 * 1024;

export interface IdempotentRun<T> {
  result: T;
  replayed: boolean;
}

export type Db = ReturnType<typeof requireDb>;

export interface IdempotencySweepResult {
  deleted: number;
  batches: number;
}
