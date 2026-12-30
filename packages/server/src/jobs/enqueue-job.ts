import { sql } from 'drizzle-orm';
import { notifyPayload } from '../notify-payload';
import { redactAuditValue } from '../redact-audit-value';
import type { EnqueueJobInput, JobsExecutor } from './job-types';

/**
 * Enqueue one background job. Callable on the pool or inside the
 * caller's transaction (pass the tx as `db`) so the job exists
 * exactly when the business write commits — the same atomicity
 * contract as the audit/outbox writer. With a `dedupeKey`, an
 * already-active job with that key wins and this call returns its
 * id with `deduped: true` instead of inserting a twin; the
 * partial unique index is the arbiter under concurrency, not a
 * read-then-write race (raw SQL because the conflict target is a
 * partial index and its predicate must repeat at the call site,
 * database.md §14). Fail-closed: empty/overlong kind or dedupe
 * key and non-object payloads throw before any insert, and
 * secret-shaped payload keys are redacted before storage. A
 * `dockflow_jobs` NOTIFY (kind only) wakes workers on commit; the
 * poll fallback covers missed pokes, exactly like the outbox relay.
 */
export async function enqueueJob(
  db: JobsExecutor,
  input: EnqueueJobInput,
): Promise<{ id: number; deduped: boolean }> {
  const kind = input.kind.trim();
  if (kind.length < 1 || kind.length > 128) {
    throw new Error(`job kind must be 1-128 characters, got ${kind.length}`);
  }
  const dedupeKey = input.dedupeKey?.trim() ? input.dedupeKey.trim() : null;
  if (dedupeKey !== null && dedupeKey.length > 255) {
    throw new Error(`job dedupeKey must be at most 255 characters, got ${dedupeKey.length}`);
  }
  const payload = input.payload ?? {};
  if (typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('job payload must be a plain object of ids and small parameters');
  }
  const inserted = await db.execute(sql`
    insert into jobs (workspace_id, user_id, kind, payload, priority, run_at,
                      max_attempts, dedupe_key, request_id)
    values (${input.workspaceId ?? null}, ${input.userId ?? null}, ${kind},
            ${JSON.stringify(redactAuditValue(payload))}::jsonb,
            ${input.priority ?? 0}, ${input.runAt ?? new Date()},
            ${Math.max(1, input.maxAttempts ?? 5)}, ${dedupeKey},
            ${input.requestId ?? null})
    on conflict (dedupe_key)
      where dedupe_key is not null and status in ('pending', 'running')
      do nothing
    returning id
  `);
  const row = inserted.rows[0] as { id?: number } | undefined;
  if (row?.id !== undefined) {
    await db.execute(sql`select pg_notify('dockflow_jobs', ${notifyPayload(kind)})`);
    return { id: Number(row.id), deduped: false };
  }
  // The active-dedupe unique refused the insert: the twin is the job.
  const existing = await db.execute(sql`
    select id from jobs
    where dedupe_key = ${dedupeKey} and status in ('pending', 'running')
    limit 1
  `);
  const twin = existing.rows[0] as { id?: number } | undefined;
  if (twin?.id === undefined) {
    throw new Error('job enqueue conflicted on dedupeKey but no active job carries it');
  }
  // The twin may already be due; poke workers so it is not left to
  // the poll interval just because this enqueue coalesced.
  await db.execute(sql`select pg_notify('dockflow_jobs', ${notifyPayload(kind)})`);
  return { id: Number(twin.id), deduped: true };
}
