import { auditEvents, outboxEvents } from '@dockflow/client/db/audit-schema';
import { sql } from 'drizzle-orm';

/**
 * Same-transaction audit + outbox writer (PLAN row 116, issue #296).
 * Call inside the business write's transaction: if the transaction rolls
 * back, neither row exists (outbox atomicity); on commit, the NOTIFY poke
 * wakes the relay, which claims pending rows FOR UPDATE SKIP LOCKED and
 * consumers dedupe (at-least-once). Payload stays ids/topic only, well
 * under the 8,000-byte NOTIFY limit. Fail-closed: empty action/topic or
 * unknown actor type throws before any insert.
 */

export type AuditActorType = 'user' | 'token' | 'system';

export interface AuditOutboxInput {
  userId?: string | null;
  actorType: AuditActorType;
  actorId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  requestId?: string | null;
  topic: string;
  payload?: Record<string, unknown>;
}

/** Minimal transaction surface so callers pass their Drizzle tx as-is. */
export interface AuditOutboxTx {
  insert: (table: typeof auditEvents | typeof outboxEvents) => {
    values: (row: Record<string, unknown>) => PromiseLike<unknown>;
  };
  execute: (query: ReturnType<typeof sql>) => PromiseLike<unknown>;
}

const ACTOR_TYPES: ReadonlySet<string> = new Set(['user', 'token', 'system']);

export async function writeAuditAndOutbox(
  tx: AuditOutboxTx,
  input: AuditOutboxInput,
): Promise<void> {
  if (!ACTOR_TYPES.has(input.actorType)) {
    throw new Error(`audit-outbox: unknown actorType ${JSON.stringify(input.actorType)}`);
  }
  if (!input.action.trim()) throw new Error('audit-outbox: action must not be empty');
  if (!input.topic.trim()) throw new Error('audit-outbox: topic must not be empty');
  await tx.insert(auditEvents).values({
    userId: input.userId ?? null,
    actorType: input.actorType,
    actorId: input.actorId ?? null,
    action: input.action,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    metadata: input.metadata ?? {},
    requestId: input.requestId ?? null,
  });
  await tx.insert(outboxEvents).values({
    userId: input.userId ?? null,
    topic: input.topic,
    payload: input.payload ?? {},
  });
  await tx.execute(sql`select pg_notify('dockflow_outbox', ${input.topic})`);
}
