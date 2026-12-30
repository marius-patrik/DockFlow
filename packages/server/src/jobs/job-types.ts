import type { getDb } from '@dockflow/client/db/index';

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
