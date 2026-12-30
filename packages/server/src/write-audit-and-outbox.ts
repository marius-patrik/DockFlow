import { sql } from 'drizzle-orm';
import { ACTOR_TYPES, type AuditOutboxInput, type AuditOutboxTx } from './audit-outbox';
import { auditEvents, outboxEvents } from './db/audit-schema';
import { notifyPayload } from './notify-payload';
import { redactAuditValue } from './redact-audit-value';
import { setRlsContext } from './workspace-rls';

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
