import type { requireDb } from './require-db';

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

export const ACTOR_TYPES: ReadonlySet<string> = new Set(['user', 'token', 'system']);

export const SENSITIVE_KEY =
  /(^|[-_])(token|secret|password|passwd|credential|credentials|authorization|cookie)($|[-_])|api[-_]?key|private[-_]?key|access[-_]?token|refresh[-_]?token|session[-_]?token/i;

export const REDACTED = '[redacted]';
