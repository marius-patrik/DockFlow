import { describe, expect, test } from 'bun:test';
import type { OutboxEvent } from '../../../packages/client/src/db/audit-schema';
import { claimableTopics } from '../../../packages/server/src/claimable-topics';
import {
  blobUploadedConsumer,
  builtInOutboxConsumers,
  mcpTokenChangedConsumer,
  mcpWriteConsumer,
} from '../../../packages/server/src/outbox-consumers';
import type {
  OutboxConsumer,
  OutboxRelayConfig,
  OutboxStore,
} from '../../../packages/server/src/outbox-relay';
import { runOutboxRelayOnce } from '../../../packages/server/src/run-outbox-relay-once';
import { settingsCache, settingsCacheKey } from '../../../packages/server/src/settings-cache';

const T0 = new Date('2026-12-30T00:00:00Z');
const CONFIG: OutboxRelayConfig = {
  batchSize: 10,
  leaseMs: 30_000,
  maxAttempts: 2,
  baseBackoffMs: 1_000,
  maxBackoffMs: 60_000,
  pollMs: 5_000,
};
const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const NODE_ID = '22222222-2222-4222-8222-222222222222';
const SHA256 = 'a'.repeat(64);

function event(partial: Partial<OutboxEvent>): OutboxEvent {
  return {
    id: 1,
    userId: 'u1',
    workspaceId: null,
    topic: 'blob.uploaded',
    payload: {},
    attempts: 0,
    status: 'pending',
    claimedBy: null,
    claimedAt: null,
    leaseExpiresAt: null,
    nextAttemptAt: T0,
    lastError: null,
    deadLetteredAt: null,
    requestId: null,
    schemaVersion: 1,
    createdAt: T0,
    deliveredAt: null,
    ...partial,
  };
}

/**
 * Fake relay transaction: each `select` resolves the next preset row
 * set; search-projection delete/insert effects are recorded. The
 * relay itself is the real `runOutboxRelayOnce`, so claim, retry,
 * dead-letter and ledger dedupe run production code.
 */
function fakeTx(selectRows: Array<Array<Record<string, unknown>>>) {
  const inserted: Array<Record<string, unknown>> = [];
  let deletes = 0;
  const tx = {
    select: () => {
      const rows = selectRows.shift() ?? [];
      const chain = {
        from: () => chain,
        innerJoin: () => chain,
        where: () => chain,
        limit: async () => rows,
        // biome-ignore lint/suspicious/noThenProperty: drizzle query builders are thenable; the fake mirrors that
        then: (resolve: (value: Array<Record<string, unknown>>) => void) => resolve(rows),
      };
      return chain;
    },
    delete: () => ({
      where: async () => {
        deletes += 1;
      },
    }),
    insert: () => ({
      values: async (rows: Array<Record<string, unknown>>) => {
        inserted.push(...rows);
      },
    }),
  };
  return { tx: tx as never, inserted, deletes: () => deletes };
}

function memoryStore(rows: OutboxEvent[], tx: never) {
  const ledger = new Set<string>();
  const store: OutboxStore = {
    async claim({ workerId, topics, batchSize, leaseMs, now }) {
      const due = rows
        .filter(
          (row) =>
            (topics === null || topics.includes(row.topic)) &&
            ((row.status === 'pending' && row.nextAttemptAt <= now) ||
              (row.status === 'claimed' &&
                row.leaseExpiresAt !== null &&
                row.leaseExpiresAt <= now)),
        )
        .slice(0, batchSize);
      for (const row of due) {
        row.status = 'claimed';
        row.claimedBy = workerId;
        row.leaseExpiresAt = new Date(now.getTime() + leaseMs);
        row.attempts += 1;
      }
      return due.map((row) => ({ ...row }));
    },
    async deliver(consumer, claimed) {
      const key = `${claimed.id}:${consumer.name}`;
      if (ledger.has(key)) return 'duplicate';
      await consumer.handle(claimed, tx);
      ledger.add(key);
      return 'delivered';
    },
    async markDelivered(eventId, workerId, now) {
      const row = rows.find((r) => r.id === eventId);
      if (!row || row.status !== 'claimed' || row.claimedBy !== workerId) return false;
      row.status = 'delivered';
      row.deliveredAt = now;
      row.claimedBy = null;
      row.leaseExpiresAt = null;
      row.lastError = null;
      return true;
    },
    async markFailed(eventId, workerId, { now, nextAttemptAt, error }) {
      const row = rows.find((r) => r.id === eventId);
      if (!row || row.status !== 'claimed' || row.claimedBy !== workerId) return false;
      row.status = nextAttemptAt === null ? 'dead_letter' : 'pending';
      row.deadLetteredAt = nextAttemptAt === null ? now : null;
      if (nextAttemptAt) row.nextAttemptAt = nextAttemptAt;
      row.claimedBy = null;
      row.leaseExpiresAt = null;
      row.lastError = error;
      return true;
    },
  };
  return store;
}

async function runUntilSettled(
  rows: OutboxEvent[],
  consumers: readonly OutboxConsumer[],
  tx: never,
) {
  const store = memoryStore(rows, tx);
  let now = T0;
  let result = await runOutboxRelayOnce(store, consumers, { workerId: 'w1', config: CONFIG, now });
  while (rows.some((row) => row.status === 'pending')) {
    now = new Date(now.getTime() + 120_000);
    result = await runOutboxRelayOnce(store, consumers, { workerId: 'w1', config: CONFIG, now });
  }
  return result;
}

async function seedSettingsCache(userId: string): Promise<() => Promise<number>> {
  let loads = 0;
  const load = async () => {
    loads += 1;
    return { data: { loads }, updatedAt: null, version: null };
  };
  await settingsCache.get(settingsCacheKey(userId), load);
  return async () => {
    await settingsCache.get(settingsCacheKey(userId), load);
    return loads;
  };
}

describe('built-in outbox consumers registry', () => {
  test('blob, mcp write and mcp token topics are claimable exactly once', () => {
    const topics = claimableTopics(builtInOutboxConsumers) ?? [];
    for (const topic of ['blob.uploaded', 'mcp.write', 'mcp.token.changed']) {
      expect(topics.filter((candidate) => candidate === topic)).toEqual([topic]);
    }
    expect(builtInOutboxConsumers.map((consumer) => consumer.name)).toEqual([
      'settings-cache-invalidate',
      'blob-uploaded-index',
      'search-projection',
      'mcp-write-audit-verify',
      'mcp-token-changed-invalidate',
    ]);
  });
});

describe('blob.uploaded consumer', () => {
  const payload = { workspaceId: WORKSPACE_ID, nodeId: NODE_ID, sha256: SHA256, versionNo: 2 };
  const versionRow = {
    nodeName: 'report.pdf',
    nodeKind: 'file',
    nodeDeletedAt: null,
    contentType: 'application/pdf',
    sizeBytes: 1234,
  };

  test('verifies the version and indexes the node owner/workspace scoped', async () => {
    const rows = [event({ payload })];
    const fake = fakeTx([[versionRow], [{ versionNo: 2 }]]);
    const result = await runUntilSettled(rows, [blobUploadedConsumer], fake.tx);
    expect(result).toMatchObject({ claimed: 1, delivered: 1, deadLettered: 0 });
    expect(rows[0]).toMatchObject({ status: 'delivered', attempts: 1 });
    expect(fake.inserted).toEqual([
      expect.objectContaining({
        userId: 'u1',
        entityType: 'node',
        entityId: NODE_ID,
        title: 'report.pdf',
        body: 'report.pdf file application/pdf version 2',
      }),
    ]);
  });

  test('a superseded version verifies without replacing newer chunks', async () => {
    const rows = [event({ payload })];
    const fake = fakeTx([[versionRow], [{ versionNo: 3 }]]);
    const result = await runUntilSettled(rows, [blobUploadedConsumer], fake.tx);
    expect(result).toMatchObject({ delivered: 1 });
    expect(fake.inserted).toEqual([]);
    expect(fake.deletes()).toBe(0);
  });

  test('a trashed node clears its search chunks', async () => {
    const rows = [event({ payload })];
    const fake = fakeTx([[{ ...versionRow, nodeDeletedAt: T0 }]]);
    const result = await runUntilSettled(rows, [blobUploadedConsumer], fake.tx);
    expect(result).toMatchObject({ delivered: 1 });
    expect(fake.deletes()).toBe(1);
    expect(fake.inserted).toEqual([]);
  });

  test('malformed payload dead-letters with the error kept', async () => {
    const rows = [event({ payload: { ...payload, sha256: 'not-a-digest' } })];
    const fake = fakeTx([]);
    const result = await runUntilSettled(rows, [blobUploadedConsumer], fake.tx);
    expect(result).toMatchObject({ deadLettered: 1, delivered: 0 });
    expect(rows[0]).toMatchObject({ status: 'dead_letter', attempts: CONFIG.maxAttempts });
    expect(rows[0]?.lastError).toContain('sha256 a hex digest');
  });

  test('a version row that does not match the event dead-letters', async () => {
    const rows = [event({ payload })];
    const fake = fakeTx([[], []]);
    const result = await runUntilSettled(rows, [blobUploadedConsumer], fake.tx);
    expect(result).toMatchObject({ deadLettered: 1 });
    expect(rows[0]?.lastError).toContain('no file version 2');
    expect(fake.inserted).toEqual([]);
  });
});

describe('mcp.write consumer', () => {
  const writeEvent = () =>
    event({
      topic: 'mcp.write',
      userId: 'mcp-write-user',
      requestId: 'req-1',
      payload: { tool: 'settings_save', actorId: 'token-1' },
    });

  test('verifies the audit row and drops cached account state', async () => {
    const reload = await seedSettingsCache('mcp-write-user');
    const rows = [writeEvent()];
    const fake = fakeTx([[{ id: 9 }]]);
    const result = await runUntilSettled(rows, [mcpWriteConsumer], fake.tx);
    expect(result).toMatchObject({ delivered: 1, deadLettered: 0 });
    expect(await reload()).toBe(2);
  });

  test('a write with no audit row dead-letters visibly', async () => {
    const rows = [writeEvent()];
    const fake = fakeTx([[], []]);
    const result = await runUntilSettled(rows, [mcpWriteConsumer], fake.tx);
    expect(result).toMatchObject({ deadLettered: 1, delivered: 0 });
    expect(rows[0]?.lastError).toContain('no audit row for tool settings_save');
  });

  test('a payload without tool or actor dead-letters before any lookup', async () => {
    const rows = [event({ topic: 'mcp.write', requestId: 'req-2', payload: {} })];
    const fake = fakeTx([]);
    const result = await runUntilSettled(rows, [mcpWriteConsumer], fake.tx);
    expect(result).toMatchObject({ deadLettered: 1 });
    expect(rows[0]?.lastError).toContain('tool, actorId required');
  });
});

describe('mcp.token.changed consumer', () => {
  const tokenEvent = (change: string) =>
    event({
      topic: 'mcp.token.changed',
      userId: 'token-user',
      payload: { tokenId: 'token-1', change },
    });

  test('revoked token verifies and drops cached account state', async () => {
    const reload = await seedSettingsCache('token-user');
    const rows = [tokenEvent('revoked')];
    const fake = fakeTx([[{ revokedAt: T0 }]]);
    const result = await runUntilSettled(rows, [mcpTokenChangedConsumer], fake.tx);
    expect(result).toMatchObject({ delivered: 1, deadLettered: 0 });
    expect(await reload()).toBe(2);
  });

  test('created event delivered after a later revocation still verifies', async () => {
    const rows = [tokenEvent('created')];
    const fake = fakeTx([[{ revokedAt: T0 }]]);
    const result = await runUntilSettled(rows, [mcpTokenChangedConsumer], fake.tx);
    expect(result).toMatchObject({ delivered: 1 });
  });

  test('revoked event for a still-active token dead-letters', async () => {
    const rows = [tokenEvent('revoked')];
    const fake = fakeTx([[{ revokedAt: null }], [{ revokedAt: null }]]);
    const result = await runUntilSettled(rows, [mcpTokenChangedConsumer], fake.tx);
    expect(result).toMatchObject({ deadLettered: 1, delivered: 0 });
    expect(rows[0]?.lastError).toContain('still active after revocation');
  });

  test('unknown change value dead-letters', async () => {
    const rows = [tokenEvent('rotated')];
    const fake = fakeTx([]);
    const result = await runUntilSettled(rows, [mcpTokenChangedConsumer], fake.tx);
    expect(result).toMatchObject({ deadLettered: 1 });
    expect(rows[0]?.lastError).toContain('change must be created or revoked');
  });
});
