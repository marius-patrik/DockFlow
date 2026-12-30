import type { getDb } from '@dockflow/client/db/index';
import type { SQL } from 'drizzle-orm';
import type { BlobStore } from '../blob-store';

/**
 * Background job queue shared types (database.md §1/§19/§23).
 * The queue is one `jobs` table claimed `FOR UPDATE SKIP LOCKED`
 * under a lease — no broker until measured need (§19). Handlers
 * register by `kind`; a kind with no worker stays honestly
 * `pending` (visible in `db.observability`), never silently
 * dropped or marked done. Delivery is at-least-once: a crash or
 * lease expiry re-claims the row, so handlers must be idempotent
 * (the `dedupe_key` active-unique makes enqueue idempotent, the
 * handler makes execution idempotent).
 */
export type JobsDb = NonNullable<ReturnType<typeof getDb>>;

/**
 * Pool or caller transaction: enqueue runs on either, so the job
 * commits exactly when the business write does.
 */
export interface JobsExecutor {
  execute: (query: SQL) => Promise<{ rows: unknown[] }>;
}

export interface EnqueueJobInput {
  kind: string;
  payload?: Record<string, unknown>;
  workspaceId?: string | null;
  userId?: string | null;
  /** Coalesces with an active job carrying the same key. */
  dedupeKey?: string | null;
  priority?: number;
  runAt?: Date;
  maxAttempts?: number;
  requestId?: string | null;
}

export interface ClaimedJob {
  id: number;
  workspaceId: string | null;
  userId: string | null;
  kind: string;
  payload: Record<string, unknown>;
  priority: number;
  attempts: number;
  maxAttempts: number;
  dedupeKey: string | null;
  requestId: string | null;
  runAt: Date;
  createdAt: Date;
}

export function claimedJobFromRow(row: Record<string, unknown>): ClaimedJob {
  const date = (value: unknown): Date => (value instanceof Date ? value : new Date(String(value)));
  return {
    id: Number(row.id),
    workspaceId: (row.workspace_id as string | null) ?? null,
    userId: (row.user_id as string | null) ?? null,
    kind: String(row.kind),
    payload: (row.payload as Record<string, unknown>) ?? {},
    priority: Number(row.priority ?? 0),
    attempts: Number(row.attempts ?? 0),
    maxAttempts: Number(row.max_attempts ?? 5),
    dedupeKey: (row.dedupe_key as string | null) ?? null,
    requestId: (row.request_id as string | null) ?? null,
    runAt: date(row.run_at),
    createdAt: date(row.created_at),
  };
}

/** Built-in job kinds; handlers register under exactly these names. */
export const JOB_KINDS = {
  workspaceExport: 'workspace.export',
  workspaceErasure: 'workspace.erase',
  accountErasure: 'account.erase',
  mediaDerivative: 'media.derivative',
} as const;

/**
 * What a handler receives: the claimed row (its `workspaceId` is the
 * tenant context to set per job, §15; `userId` is the requesting
 * account whose authorization the handler re-checks at execution
 * time, because membership may have changed since enqueue) plus the
 * server-side processing surfaces. Payload carries ids and small
 * parameters only — never bytes, never secrets.
 */
export interface JobHandlerContext {
  db: JobsDb;
  blobStore: BlobStore;
}

/**
 * One registered handler per `kind`. `handle` must be idempotent
 * (at-least-once delivery): completing against data that is already
 * gone is a no-op success, while a refusal that needs an operator
 * (authorization lost, malformed payload, unknown recipe) throws —
 * the worker retries with backoff and dead-letters visibly, never
 * silently drops. Long handlers outliving the lease are re-claimed
 * by another worker; the lease-fenced settle discards the slow
 * worker's outcome, so idempotence is what makes that safe.
 */
export interface JobHandler {
  kind: string;
  handle: (job: ClaimedJob, context: JobHandlerContext) => Promise<void>;
}

export interface JobWorkerConfig {
  batchSize: number;
  leaseMs: number;
  pollMs: number;
}

export const DEFAULT_JOB_WORKER_CONFIG: JobWorkerConfig = {
  batchSize: 10,
  // Export/erasure of a large workspace is minutes of work; the
  // lease must cover a healthy run, and idempotent handlers plus
  // fenced settle cover the unhealthy one.
  leaseMs: 5 * 60_000,
  pollMs: 5_000,
};

/**
 * The worker's persistence seam (mirrors the outbox relay store):
 * production wraps claim/complete/fail over the `jobs` table, unit
 * tests drive the loop against a fake. Settle calls are
 * lease-fenced — false/null means another worker owns the job now.
 */
export interface JobsStore {
  claim: (input: {
    workerId: string;
    kinds: readonly string[];
    batchSize: number;
    leaseMs: number;
    now: Date;
  }) => Promise<ClaimedJob[]>;
  complete: (input: { jobId: number; workerId: string; now: Date }) => Promise<boolean>;
  fail: (input: {
    jobId: number;
    workerId: string;
    error: string;
    now: Date;
  }) => Promise<'pending' | 'dead_letter' | null>;
}

export interface JobWorkerRunResult {
  claimed: number;
  completed: number;
  retried: number;
  deadLettered: number;
  /** Settles refused because another worker took the lease over. */
  fenced: number;
}
