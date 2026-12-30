import { auditEvents, outboxEvents } from '@dockflow/client/db/audit-schema';
import { sql } from 'drizzle-orm';
import { notifyPayload } from './notify-payload';
import type { requireDb } from './procedure';
import { setRlsContext } from './workspace-rls';

/**
 * Same-transaction audit + outbox writer (DB slice 3, issue #296).
 * Call inside the business write's transaction: if the transaction rolls
 * back, neither row exists (outbox atomicity); on commit, the NOTIFY poke
 * wakes the relay, which claims pending rows FOR UPDATE SKIP LOCKED and
 * consumers dedupe (at-least-once). Payload stays ids/topic only, well
 * under the 8,000-byte NOTIFY limit. Fail-closed: empty action/topic or
 * unknown actor type throws before any insert, and secret-shaped
 * metadata/payload keys are redacted before they can reach storage.
 *
 * RLS context (database.md §15): the writer stamps the transaction
 * with the context its rows need under the audit/outbox
 * member-or-system policies (`db/audit-outbox-rls-sql.ts`) — the
 * named user (plus workspace pin) for user/token actors, the
 * audited system path for system actors and identity-less rows.
 * Callers pass the verified actor identity; a user/token row naming
 * a workspace the user is not a member of is refused by WITH CHECK
 * under a non-owner role, by design.
 */

export type AuditActorType = 'user' | 'token' | 'system';

export interface AuditOutboxInput {
  userId?: string | null;
  workspaceId?: string | null;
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

type Db = ReturnType<typeof requireDb>;
/** The Drizzle transaction every caller already holds. */
export type AuditOutboxTx = Parameters<Parameters<Db['transaction']>[0]>[0];

const ACTOR_TYPES: ReadonlySet<string> = new Set(['user', 'token', 'system']);
const SENSITIVE_KEY =
  /(^|[-_])(token|secret|password|passwd|credential|credentials|authorization|cookie)($|[-_])|api[-_]?key|private[-_]?key|access[-_]?token|refresh[-_]?token|session[-_]?token/i;
const REDACTED = '[redacted]';

/** Deep-copy a JSON-shaped value with secret-shaped keys redacted. */
export function redactAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        SENSITIVE_KEY.test(key) ? REDACTED : redactAuditValue(entry),
      ]),
    );
  }
  return value;
}

export async function writeAuditAndOutbox(
  tx: AuditOutboxTx,
  input: AuditOutboxInput,
): Promise<void> {
  if (!ACTOR_TYPES.has(input.actorType)) {
    throw new Error(`audit-outbox: unknown actorType ${JSON.stringify(input.actorType)}`);
  }
  if (!input.action.trim()) throw new Error('audit-outbox: action must not be empty');
  if (!input.topic.trim()) throw new Error('audit-outbox: topic must not be empty');
  await setRlsContext(tx, {
    userId: input.userId ?? null,
    workspaceId: input.workspaceId ?? null,
    systemActor: input.actorType === 'system' || !input.userId,
  });
  await tx.insert(auditEvents).values({
    userId: input.userId ?? null,
    workspaceId: input.workspaceId ?? null,
    actorType: input.actorType,
    actorId: input.actorId ?? null,
    action: input.action,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    metadata: redactAuditValue(input.metadata ?? {}) as Record<string, unknown>,
    requestId: input.requestId ?? null,
  });
  await tx.insert(outboxEvents).values({
    userId: input.userId ?? null,
    workspaceId: input.workspaceId ?? null,
    topic: input.topic,
    payload: redactAuditValue(input.payload ?? {}) as Record<string, unknown>,
    requestId: input.requestId ?? null,
  });
  await tx.execute(sql`select pg_notify('dockflow_outbox', ${notifyPayload(input.topic)})`);
}
