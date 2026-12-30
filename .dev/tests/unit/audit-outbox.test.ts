import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import type { AuditOutboxTx } from '../../../packages/server/src/audit-outbox';
import { auditEvents, outboxEvents } from '../../../packages/server/src/db/audit-schema';
import { redactAuditValue } from '../../../packages/server/src/redact-audit-value';
import { writeAuditAndOutbox } from '../../../packages/server/src/write-audit-and-outbox';

function fakeTx() {
  const inserts: { table: unknown; row: Record<string, unknown> }[] = [];
  const executed: unknown[] = [];
  const tx = {
    insert: (table: unknown) => ({
      values: async (row: Record<string, unknown>) => {
        inserts.push({ table, row });
      },
    }),
    execute: async (query: unknown) => {
      executed.push(query);
    },
  } as unknown as AuditOutboxTx;
  return { tx, inserts, executed };
}

describe('audit + outbox schema (row 116)', () => {
  test('tables carry identity PK, timestamptz and pending partial index', () => {
    const audit = getTableConfig(auditEvents);
    const outbox = getTableConfig(outboxEvents);
    expect(audit.name).toBe('audit_events');
    expect(outbox.name).toBe('outbox_events');
    expect(audit.columns.find((c) => c.name === 'created_at')?.columnType).toContain('Timestamp');
    expect(outbox.indexes.map((i) => i.config.name)).toContain('outbox_events_pending_idx');
    expect(audit.checks.map((c) => c.name)).toContain('audit_events_actor_type');
  });
});

describe('writeAuditAndOutbox', () => {
  test('inserts audit then outbox then NOTIFY poke, defaults applied', async () => {
    const { tx, inserts, executed } = fakeTx();
    await writeAuditAndOutbox(tx, {
      userId: 'u1',
      actorType: 'token',
      action: 'document.update',
      topic: 'document.changed',
    });
    expect(inserts).toHaveLength(2);
    expect(inserts[0]?.table).toBe(auditEvents);
    expect(inserts[0]?.row).toMatchObject({
      userId: 'u1',
      actorType: 'token',
      action: 'document.update',
      metadata: {},
    });
    expect(inserts[1]?.table).toBe(outboxEvents);
    expect(inserts[1]?.row).toMatchObject({ topic: 'document.changed', payload: {} });
    // RLS context stamp, then the NOTIFY poke.
    expect(executed).toHaveLength(2);
  });

  test('secret-shaped metadata and payload keys are redacted before storage', async () => {
    const { tx, inserts } = fakeTx();
    await writeAuditAndOutbox(tx, {
      userId: 'u1',
      actorType: 'user',
      action: 'mcp.token.created',
      topic: 'mcp.token.changed',
      metadata: { name: 'ci', token: 'sekrit', nested: { apiKey: 'sekrit', role: 'member' } },
      payload: { tokenId: 't1', password: 'sekrit' },
    });
    expect(inserts[0]?.row.metadata).toEqual({
      name: 'ci',
      token: '[redacted]',
      nested: { apiKey: '[redacted]', role: 'member' },
    });
    // tokenId is an identifier, not a secret: it survives.
    expect(inserts[1]?.row.payload).toEqual({ tokenId: 't1', password: '[redacted]' });
    expect(redactAuditValue([{ secret: 1, keep: 2 }])).toEqual([{ secret: '[redacted]', keep: 2 }]);
  });

  test('fail-closed: empty action/topic or unknown actor inserts nothing', async () => {
    for (const bad of [
      { actorType: 'user' as const, action: ' ', topic: 'x' },
      { actorType: 'user' as const, action: 'x', topic: '' },
      { actorType: 'root' as never, action: 'x', topic: 'y' },
    ]) {
      const { tx, inserts, executed } = fakeTx();
      await expect(writeAuditAndOutbox(tx, bad)).rejects.toThrow('audit-outbox:');
      expect(inserts).toHaveLength(0);
      expect(executed).toHaveLength(0);
    }
  });
});
